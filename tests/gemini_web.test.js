'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {parseUsagePage} = require('../gemini-web/content.js');
const {
    USAGE_URL,
    MONITOR_URL,
    isUsagePage,
    isMonitorUrl,
    createBackgroundController,
} = require('../gemini-web/background.js');

function createMockChrome({windows = [{id: 1, focused: true}], initialTabs = []} = {}) {
    const localStore = {};
    const sessionStore = {};
    const alarms = new Map();
    const tabs = initialTabs.map(tab => ({status: 'complete', active: false, ...tab}));
    let nextTabId = tabs.reduce((max, tab) => Math.max(max, tab.id), 100) + 1;
    const calls = {
        created: [],
        reloaded: [],
        updated: [],
        native: [],
        badges: [],
        titles: [],
    };
    let nativeResult = {ok: true};

    const api = {
        storage: {
            local: {
                async get(defaults) {
                    const out = {...defaults};
                    for (const key of Object.keys(defaults)) {
                        if (key in localStore)
                            out[key] = localStore[key];
                    }
                    return out;
                },
                async set(patch) {
                    Object.assign(localStore, patch);
                },
            },
            session: {
                async get(defaults) {
                    const out = {...defaults};
                    for (const key of Object.keys(defaults)) {
                        if (key in sessionStore)
                            out[key] = sessionStore[key];
                    }
                    return out;
                },
                async set(patch) {
                    Object.assign(sessionStore, patch);
                },
                async remove(key) {
                    delete sessionStore[key];
                },
            },
        },
        alarms: {
            async get(name) {
                return alarms.get(name) ?? null;
            },
            async create(name, info) {
                alarms.set(name, {name, ...info});
            },
            async clear(name) {
                return alarms.delete(name);
            },
        },
        windows: {
            async getAll() {
                return windows.slice();
            },
        },
        tabs: {
            async get(tabId) {
                const tab = tabs.find(item => item.id === tabId);
                if (!tab)
                    throw new Error(`No tab with id: ${tabId}`);
                return {...tab};
            },
            async query({url}) {
                const prefix = url.replace(/\*$/, '');
                return tabs
                    .filter(tab => typeof tab.url === 'string' && tab.url.startsWith(prefix))
                    .map(tab => ({...tab}));
            },
            async create(props) {
                const tab = {id: nextTabId++, status: 'complete', active: false, ...props};
                tabs.push(tab);
                calls.created.push(tab);
                return {...tab};
            },
            async reload(tabId) {
                calls.reloaded.push(tabId);
            },
            async update(tabId, props) {
                const tab = tabs.find(item => item.id === tabId);
                if (!tab)
                    throw new Error(`No tab with id: ${tabId}`);
                Object.assign(tab, props);
                calls.updated.push({tabId, props});
                return {...tab};
            },
        },
        action: {
            setBadgeText({text}) {
                calls.badges.push(text);
            },
            setTitle({title}) {
                calls.titles.push(title);
            },
        },
        runtime: {
            async sendNativeMessage(host, payload) {
                calls.native.push({host, payload});
                return nativeResult;
            },
        },
    };

    return {
        api,
        calls,
        tabs,
        localStore,
        alarms,
        setWindows(next) {
            windows.splice(0, windows.length, ...next);
        },
        setNativeResult(next) {
            nativeResult = next;
        },
    };
}

test('parseUsagePage parses Korean and English usage pages', () => {
    const ko = parseUsagePage([
        '현재 사용량',
        '4% 사용',
        '오후 7:19에 초기화',
        '주간 한도',
        '0% 사용',
        '12월 19일 오후 2:19에 초기화',
    ].join('\n'));
    assert.deepEqual(ko, {
        primary: {utilization: 4, resetLabel: '오후 7:19에 초기화'},
        secondary: {utilization: 0, resetLabel: '12월 19일 오후 2:19에 초기화'},
    });

    const en = parseUsagePage([
        'Current usage',
        '12.5% used',
        'Resets at 7:19 PM',
        'Weekly limit',
        '30% used',
        'Resets Dec 19',
    ].join('\n'));
    assert.deepEqual(en, {
        primary: {utilization: 12.5, resetLabel: 'Resets at 7:19 PM'},
        secondary: {utilization: 30, resetLabel: 'Resets Dec 19'},
    });

    assert.equal(parseUsagePage('현재 사용량\n105% 사용\n주간 한도\n0% 사용'), null);
    assert.equal(parseUsagePage('현재 사용량\n4% 사용'), null);
});

test('URL helpers match usage pages cleanly', () => {
    assert.equal(isUsagePage(USAGE_URL), true);
    assert.equal(isUsagePage(`${USAGE_URL}/`), true);
    assert.equal(isUsagePage(MONITOR_URL), true);
    assert.equal(isUsagePage('https://gemini.google.com/app'), false);
    assert.equal(isMonitorUrl(MONITOR_URL), true);
    assert.equal(isMonitorUrl(USAGE_URL), false);
});

test('does not open a new Chrome window when zero normal windows exist', async () => {
    const mock = createMockChrome({windows: []});
    const controller = createBackgroundController(mock.api);

    await controller.handleInstalled();
    await controller.handleAlarm({name: 'gemini-web-usage'});

    assert.equal(mock.calls.created.length, 0);
    assert.equal(mock.alarms.has('gemini-web-usage'), true);
});

test('does not hijack or reload a normal user usage tab and avoids duplicate monitor tabs', async () => {
    const mock = createMockChrome({
        initialTabs: [{id: 7, url: USAGE_URL, active: true}],
    });
    const controller = createBackgroundController(mock.api);

    await Promise.all([
        controller.handleInstalled(),
        controller.handleAlarm({name: 'gemini-web-usage'}),
    ]);

    assert.equal(mock.calls.created.length, 1);
    assert.equal(mock.calls.created[0].url, MONITOR_URL);
    assert.equal(mock.calls.created[0].active, false);
    assert.equal(mock.calls.reloaded.includes(7), false);
});

test('recovers monitor tab after window close or startup without creating duplicates', async () => {
    const mock = createMockChrome();
    const controller = createBackgroundController(mock.api);

    await controller.handleInstalled();
    const createdId = mock.localStore.monitorTabId;
    assert.equal(typeof createdId, 'number');

    // Window closing is not an explicit pause.
    mock.tabs.length = 0;
    await controller.handleTabRemoved(createdId, {isWindowClosing: true});
    assert.equal(mock.localStore.paused, false);

    await controller.handleStartup();
    assert.equal(mock.calls.created.length, 2);
});

test('closing monitor tab manually pauses auto-refresh until action icon is clicked', async () => {
    const mock = createMockChrome();
    const controller = createBackgroundController(mock.api);

    await controller.handleInstalled();
    const createdId = mock.localStore.monitorTabId;

    mock.tabs.length = 0;
    await controller.handleTabRemoved(createdId, {isWindowClosing: false});
    assert.equal(mock.localStore.paused, true);
    assert.equal(mock.alarms.has('gemini-web-usage'), false);
    assert.equal(mock.calls.badges.at(-1), 'OFF');

    await controller.handleAlarm({name: 'gemini-web-usage'});
    assert.equal(mock.calls.created.length, 1);

    await controller.handleActionClick();
    assert.equal(mock.localStore.paused, false);
    assert.equal(mock.alarms.has('gemini-web-usage'), true);
    assert.equal(mock.calls.created.length, 2);
    assert.equal(mock.calls.badges.at(-1), '');
});

test('stalled monitor tab switches to navigation update and recovers on message', async () => {
    const mock = createMockChrome();
    const controller = createBackgroundController(mock.api);

    await controller.handleInstalled();
    const tabId = mock.localStore.monitorTabId;

    await controller.handleAlarm({name: 'gemini-web-usage'});
    assert.deepEqual(mock.calls.reloaded, [tabId]);
    assert.equal(mock.calls.updated.length, 0);

    await controller.handleAlarm({name: 'gemini-web-usage'});
    assert.equal(mock.calls.updated.length, 1);
    assert.deepEqual(mock.calls.updated[0], {tabId, props: {url: MONITOR_URL}});

    const usage = {primary: {utilization: 4, resetLabel: null}, secondary: {utilization: 0, resetLabel: null}};
    await controller.handleUsageMessage({type: 'gemini-usage', usage}, {url: MONITOR_URL, tab: {id: tabId}});
    assert.equal(mock.localStore.missedRefreshes, 0);
    assert.equal(mock.calls.native.length, 1);
});

test('off-origin logged-out tab does not spawn infinite tabs', async () => {
    const mock = createMockChrome({
        initialTabs: [{id: 55, url: undefined, active: false}],
    });
    const controller = createBackgroundController(mock.api);
    await mock.api.storage.local.set({monitorTabId: 55, lastReportedAt: 0, missedRefreshes: 1});

    await controller.handleAlarm({name: 'gemini-web-usage'});
    await controller.handleAlarm({name: 'gemini-web-usage'});

    assert.equal(mock.calls.created.length, 0);
    assert.equal(mock.calls.badges.at(-1), '!');
});

const USAGE_URL = 'https://gemini.google.com/usage';
const MONITOR_URL = `${USAGE_URL}#gnome-usage`;
const HOST = 'io.github.minjea31.gemini_usage';
const REFRESH_ALARM = 'gemini-web-usage';
const RELOAD_PENDING_MS = 45000;
const STALL_NAVIGATE_THRESHOLD = 2;
const ACTIVE_TITLE = 'Gemini 웹 한도 새로고침';
const PAUSED_TITLE = 'Gemini 웹 한도 새로고침 (일시 중지됨 — 클릭하여 다시 시작)';
const ERROR_TITLE = 'Gemini 웹 한도 새로고침 (로그인 또는 연결 확인 필요)';

function normalizeUsageBase(url) {
    return url?.split(/[?#]/, 1)[0]?.replace(/\/$/, '') ?? '';
}

function isUsagePage(url) {
    return normalizeUsageBase(url) === USAGE_URL;
}

function isMonitorUrl(url) {
    return typeof url === 'string' && normalizeUsageBase(url) === USAGE_URL && url.includes('#gnome-usage');
}

function createBackgroundController(api = chrome) {
    let refreshQueue = Promise.resolve();

    function enqueue(task) {
        const next = refreshQueue.then(task, task);
        refreshQueue = next.catch(() => {});
        return next;
    }

    async function getState() {
        const state = await api.storage.local.get({
            monitorTabId: null,
            paused: false,
            missedRefreshes: 0,
            lastAttemptAt: 0,
            lastReportedAt: 0,
        });
        if (state.monitorTabId === null && api.storage.session) {
            const session = await api.storage.session.get({monitorTabId: null});
            if (typeof session.monitorTabId === 'number')
                state.monitorTabId = session.monitorTabId;
        }
        return state;
    }

    async function saveState(patch) {
        await api.storage.local.set(patch);
        if ('monitorTabId' in patch && api.storage.session) {
            if (patch.monitorTabId === null)
                await api.storage.session.remove('monitorTabId');
            else
                await api.storage.session.set({monitorTabId: patch.monitorTabId});
        }
    }

    function setBadge(text, title) {
        api.action.setBadgeText({text});
        if (title && api.action.setTitle)
            api.action.setTitle({title});
    }

    function reportError(error) {
        console.warn('Gemini web usage:', error?.message ?? error);
        setBadge('!', ERROR_TITLE);
    }

    async function getTabById(tabId) {
        if (typeof tabId !== 'number')
            return null;
        try {
            return await api.tabs.get(tabId);
        } catch {
            return null;
        }
    }

    async function findMonitorTab(state) {
        const savedTab = await getTabById(state.monitorTabId);
        if (savedTab) {
            const savedUrl = savedTab.url || savedTab.pendingUrl;
            if (isUsagePage(savedUrl))
                return {tab: savedTab, status: 'usage'};
            if (savedTab.active)
                return {tab: null, status: 'repurposed'};
            return {tab: savedTab, status: 'off_usage'};
        }

        const tabs = await api.tabs.query({url: `${USAGE_URL}*`});
        const tagged = tabs.find(tab => isMonitorUrl(tab.url || tab.pendingUrl));
        if (tagged) {
            await saveState({monitorTabId: tagged.id});
            return {tab: tagged, status: 'usage'};
        }
        return {tab: null, status: 'missing'};
    }

    async function ensureAlarm() {
        const {paused} = await api.storage.local.get({paused: false});
        if (paused) {
            await api.alarms.clear(REFRESH_ALARM);
            return;
        }
        if (!await api.alarms.get(REFRESH_ALARM))
            await api.alarms.create(REFRESH_ALARM, {periodInMinutes: 1});
    }

    async function createMonitorTab() {
        const windows = await api.windows.getAll({windowTypes: ['normal']});
        if (windows.length === 0)
            return null;

        const targetWindow = windows.find(win => win.focused) ?? windows[0];
        const opened = await api.tabs.create({
            windowId: targetWindow.id,
            url: MONITOR_URL,
            active: false,
        });
        await saveState({
            monitorTabId: opened.id,
            lastAttemptAt: Date.now(),
            missedRefreshes: 0,
        });
        return opened;
    }

    async function refreshMonitor(createIfMissing, options = {}) {
        const {force = false} = options;
        return enqueue(async () => {
            const state = await getState();
            if (state.paused && !force)
                return;

            const found = await findMonitorTab(state);
            const now = Date.now();

            if (found.status === 'repurposed') {
                await saveState({monitorTabId: null, missedRefreshes: 0});
                if (createIfMissing)
                    await createMonitorTab();
                return;
            }

            if (found.tab) {
                const {tab} = found;
                if (!force && tab.status === 'loading' && now - state.lastAttemptAt < RELOAD_PENDING_MS)
                    return;

                const tabUrl = tab.url || tab.pendingUrl || '';
                if (found.status === 'off_usage') {
                    if (!force && state.lastReportedAt === 0 && state.missedRefreshes >= 1) {
                        setBadge('!', ERROR_TITLE);
                        return;
                    }
                    const nextMissed = state.missedRefreshes + 1;
                    await saveState({lastAttemptAt: now, missedRefreshes: nextMissed});
                    if (force || tabUrl.startsWith('https://gemini.google.com/')) {
                        await api.tabs.update(tab.id, {url: MONITOR_URL});
                    } else {
                        await api.tabs.reload(tab.id);
                    }
                    if (nextMissed >= STALL_NAVIGATE_THRESHOLD)
                        setBadge('!', ERROR_TITLE);
                    return;
                }

                const nextMissed = state.missedRefreshes + 1;
                await saveState({lastAttemptAt: now, missedRefreshes: nextMissed});
                if (nextMissed >= STALL_NAVIGATE_THRESHOLD) {
                    await api.tabs.update(tab.id, {url: MONITOR_URL});
                } else {
                    await api.tabs.reload(tab.id);
                }
                return;
            }

            if (createIfMissing)
                await createMonitorTab();
        });
    }

    async function handleInstalled() {
        await saveState({paused: false, missedRefreshes: 0});
        setBadge('', ACTIVE_TITLE);
        await ensureAlarm();
        await refreshMonitor(true, {force: true});
    }

    async function handleStartup() {
        const state = await getState();
        if (state.paused) {
            setBadge('OFF', PAUSED_TITLE);
            await ensureAlarm();
            return;
        }
        setBadge('', ACTIVE_TITLE);
        await ensureAlarm();
        await refreshMonitor(true);
    }

    async function handleActionClick() {
        await saveState({paused: false, missedRefreshes: 0});
        setBadge('', ACTIVE_TITLE);
        await ensureAlarm();
        await refreshMonitor(true, {force: true});
    }

    async function handleAlarm(alarm) {
        if (alarm?.name !== REFRESH_ALARM)
            return;
        const {paused} = await api.storage.local.get({paused: false});
        if (paused)
            return;
        await refreshMonitor(true);
    }

    async function handleTabRemoved(tabId, removeInfo) {
        const state = await getState();
        if (tabId !== state.monitorTabId)
            return;

        if (removeInfo?.isWindowClosing) {
            await saveState({monitorTabId: null, missedRefreshes: 0});
            return;
        }

        await saveState({monitorTabId: null, paused: true, missedRefreshes: 0});
        await api.alarms.clear(REFRESH_ALARM);
        setBadge('OFF', PAUSED_TITLE);
    }

    async function handleUsageMessage(message, sender) {
        if (message?.type !== 'gemini-usage' || !isUsagePage(sender?.url))
            return null;

        const result = await api.runtime.sendNativeMessage(HOST, message.usage);
        if (!result?.ok)
            throw new Error('Local quota cache rejected the data');

        const state = await getState();
        const patch = {
            missedRefreshes: 0,
            lastReportedAt: Date.now(),
        };
        if (sender?.tab?.id && isMonitorUrl(sender.url))
            patch.monitorTabId = sender.tab.id;
        if (!state.paused)
            setBadge('', ACTIVE_TITLE);
        await saveState(patch);
        return {ok: true};
    }

    return {
        ensureAlarm,
        refreshMonitor,
        handleInstalled,
        handleStartup,
        handleActionClick,
        handleAlarm,
        handleTabRemoved,
        handleUsageMessage,
        reportError,
    };
}

if (typeof chrome !== 'undefined' && chrome.runtime?.id) {
    const controller = createBackgroundController(chrome);
    controller.ensureAlarm().catch(controller.reportError);

    chrome.runtime.onInstalled.addListener(() => {
        controller.handleInstalled().catch(controller.reportError);
    });
    chrome.runtime.onStartup.addListener(() => {
        controller.handleStartup().catch(controller.reportError);
    });
    chrome.action.onClicked.addListener(() => {
        controller.handleActionClick().catch(controller.reportError);
    });
    chrome.alarms.onAlarm.addListener(alarm => {
        controller.handleAlarm(alarm).catch(controller.reportError);
    });
    chrome.tabs.onRemoved.addListener((tabId, removeInfo) => {
        controller.handleTabRemoved(tabId, removeInfo).catch(controller.reportError);
    });
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        if (message?.type !== 'gemini-usage' || !isUsagePage(sender?.url))
            return false;

        controller.handleUsageMessage(message, sender)
            .then(result => sendResponse(result ?? {ok: false}))
            .catch(error => {
                controller.reportError(error);
                sendResponse({ok: false, error: error?.message ?? 'Native message failed'});
            });
        return true;
    });
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        USAGE_URL,
        MONITOR_URL,
        isUsagePage,
        isMonitorUrl,
        createBackgroundController,
    };
}

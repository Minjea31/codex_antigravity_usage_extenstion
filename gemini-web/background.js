const USAGE_URL = 'https://gemini.google.com/usage';
const MONITOR_URL = `${USAGE_URL}#gnome-usage`;
const HOST = 'io.github.minjea31.gemini_usage';
const REFRESH_ALARM = 'gemini-web-usage';

function isUsagePage(url) {
    return url?.split(/[?#]/, 1)[0] === USAGE_URL;
}

async function findMonitorTab() {
    const tabs = await chrome.tabs.query({url: `${USAGE_URL}*`});
    const {monitorTabId} = await chrome.storage.session.get('monitorTabId');
    return tabs.find(tab => tab.id === monitorTabId && isUsagePage(tab.url)) ??
        tabs.find(tab => tab.url === MONITOR_URL);
}

async function refreshMonitor(createIfMissing) {
    const tab = await findMonitorTab();
    if (tab) {
        await chrome.tabs.reload(tab.id);
    } else if (createIfMissing) {
        const opened = await chrome.tabs.create({url: MONITOR_URL, active: false});
        await chrome.storage.session.set({monitorTabId: opened.id});
    }
}

async function scheduleRefresh() {
    if (!await chrome.alarms.get(REFRESH_ALARM))
        await chrome.alarms.create(REFRESH_ALARM, {periodInMinutes: 1});
}

function reportError(error) {
    console.warn('Gemini web usage:', error.message);
    chrome.action.setBadgeText({text: '!'});
}

chrome.runtime.onInstalled.addListener(() => {
    scheduleRefresh().catch(reportError);
    refreshMonitor(true).catch(reportError);
});
chrome.runtime.onStartup.addListener(() => scheduleRefresh().catch(reportError));
chrome.action.onClicked.addListener(() => refreshMonitor(true).catch(reportError));
chrome.alarms.onAlarm.addListener(alarm => {
    if (alarm.name === REFRESH_ALARM)
        refreshMonitor(false).catch(reportError);
});

chrome.runtime.onMessage.addListener((message, sender) => {
    if (message?.type !== 'gemini-usage' || !isUsagePage(sender.url))
        return;

    chrome.runtime.sendNativeMessage(HOST, message.usage)
        .then(result => {
            if (!result?.ok)
                throw new Error('Local quota cache rejected the data');
            chrome.action.setBadgeText({text: ''});
        })
        .catch(reportError);
});

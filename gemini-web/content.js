function parseUsagePage(text) {
    const heading = /현재 사용량|주간 한도|\bCurrent usage\b|\bWeekly limit\b/gi;
    const headings = [...text.matchAll(heading)];
    const windows = {};

    for (const [index, match] of headings.entries()) {
        const key = /주간|weekly/i.test(match[0]) ? 'secondary' : 'primary';
        const start = match.index + match[0].length;
        const section = text.slice(start, Math.min(start + 240, headings[index + 1]?.index ?? text.length));
        const percent = section.match(/(?<![\d.,+-])(\d{1,3}(?:[.,]\d+)?)\s*%\s*(?:used\b|사용)/i);
        if (!percent)
            continue;

        const utilization = Number(percent[1].replace(',', '.'));
        if (utilization > 100)
            continue;

        const reset = section.split('\n').map(line => line.trim())
            .find(line => line.length <= 100 && /^(?:resets?\b)|초기화(?:됩니다|됨)?\.?$/i.test(line));
        windows[key] ??= {utilization, resetLabel: reset ?? null};
    }

    return windows.primary && windows.secondary ? windows : null;
}

if (typeof location !== 'undefined' && typeof document !== 'undefined' && /^\/usage\/?$/.test(location.pathname) && document.body) {
    let sent = false;
    let observer;
    let pollId;
    let stopId;

    const cleanup = () => {
        observer?.disconnect();
        clearInterval(pollId);
        clearTimeout(stopId);
    };

    const reportUsage = () => {
        if (sent)
            return;

        const usage = parseUsagePage(document.body?.innerText ?? '');
        if (!usage)
            return;

        sent = true;
        cleanup();
        chrome.runtime.sendMessage({type: 'gemini-usage', usage}).then(response => {
            if (response && response.ok === false)
                console.warn('Could not cache Gemini web usage:', response.error ?? 'unknown error');
        }).catch(error => {
            console.warn('Could not send Gemini web usage:', error.message);
        });
    };

    observer = new MutationObserver(reportUsage);
    observer.observe(document.body, {childList: true, characterData: true, subtree: true});
    pollId = setInterval(reportUsage, 1000);
    stopId = setTimeout(cleanup, 45000);
    window.addEventListener('pagehide', cleanup, {once: true});
    reportUsage();
}

if (typeof module !== 'undefined' && module.exports)
    module.exports = {parseUsagePage};

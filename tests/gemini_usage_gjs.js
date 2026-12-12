imports.searchPath.unshift('.');
const {parseWebUsage, parseUsage, mergeGeminiUsage} = imports.geminiUsage;

function assert(cond, msg) {
    if (!cond)
        throw new Error(msg);
}

const samplePayload = JSON.stringify({
    observedAt: 1000,
    primary: {utilization: 4, resetLabel: '오후 7:19에 초기화'},
    secondary: {utilization: 0, resetLabel: '12월 19일 오후 2:19에 초기화'},
});

// Fresh web cache
const fresh = parseWebUsage(samplePayload, 1060);
assert(fresh.stale === false, 'fresh cache should have stale === false');
assert(fresh.error === null, 'fresh cache should have error === null');
assert(fresh.primary.utilization === 4, 'fresh primary utilization');
assert(fresh.secondary.utilization === 0, 'fresh secondary utilization');
assert(fresh.observedAt === 1000, 'fresh observedAt');

// Stale web cache (> 180s) preserves quotas instead of dropping them
const stale = parseWebUsage(samplePayload, 1300);
assert(stale.stale === true, 'stale cache should have stale === true');
assert(typeof stale.error === 'string' && stale.error.length > 0, 'stale cache should include error message');
assert(stale.primary.utilization === 4, 'stale cache must preserve primary');
assert(stale.secondary.utilization === 0, 'stale cache must preserve secondary');
assert(stale.observedAt === 1000, 'stale cache must preserve observedAt');

// Negative clock skew marks stale without discarding valid numbers
const future = parseWebUsage(samplePayload, 900);
assert(future.stale === true, 'future observedAt should be treated as stale/unverified');
assert(future.primary.utilization === 4, 'future observedAt preserves primary');

// Corrupt payload throws
let threw = false;
try {
    parseWebUsage(JSON.stringify({observedAt: 1000, primary: {utilization: 150}}), 1000);
} catch {
    threw = true;
}
assert(threw, 'out-of-range utilization should throw');

// Transient error preserves prior web data as stale, without mixing CLI
const prevWeb = mergeGeminiUsage('web', null, fresh);
const afterError = mergeGeminiUsage('web', prevWeb, {error: 'Gemini 웹 한도를 읽을 수 없습니다'});
assert(afterError.stale === true, 'transient read error marks previous web data stale');
assert(afterError.primary.utilization === 4, 'transient read error preserves previous web primary');
assert(afterError.error === 'Gemini 웹 한도를 읽을 수 없습니다', 'preserves latest error');

// CLI mode never inherits web data, and transient CLI error preserves prior CLI data as stale
const cliResult = mergeGeminiUsage('antigravity', prevWeb, {error: 'CLI error'});
assert(!cliResult.primary, 'CLI mode must not mix with prior web data');
assert(cliResult.error === 'CLI error', 'CLI error preserved');

// parseUsage still parses Antigravity CLI JSON
const cliParsed = parseUsage(JSON.stringify({
    status: 'SUCCESS',
    command: {
        data: {
            groups: [{
                buckets: [
                    {id: 'gemini-5h', remaining_fraction: 0.75, reset_time: '2026-12-12T10:00:00Z'},
                    {id: 'gemini-weekly', remaining_fraction: 0.9, reset_time: '2026-12-19T10:00:00Z'},
                ],
            }],
        },
    },
}));
assert(Math.round(cliParsed.primary.utilization) === 25, 'CLI primary parsed');
assert(Math.round(cliParsed.secondary.utilization) === 10, 'CLI secondary parsed');

const prevCli = mergeGeminiUsage('antigravity', null, cliParsed);
const staleCli = mergeGeminiUsage('antigravity', prevCli, {error: 'Gemini 사용량 조회 시간이 초과되었습니다'});
assert(staleCli.stale === true, 'transient CLI error marks prior CLI data stale');
assert(Math.round(staleCli.secondary.utilization) === 10, 'transient CLI error preserves prior CLI secondary');

print('GJS geminiUsage tests passed');

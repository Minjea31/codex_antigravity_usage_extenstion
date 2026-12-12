const {Gio, GLib} = imports.gi;

const TIMEOUT_SECONDS = 20;
const WEB_USAGE_MAX_AGE_SECONDS = 180;

function parseWebUsage(text, now = Math.floor(Date.now() / 1000)) {
    const data = JSON.parse(text);
    const age = now - data?.observedAt;
    if (!Number.isInteger(data?.observedAt) || age < 0 || age > WEB_USAGE_MAX_AGE_SECONDS)
        return {error: 'Gemini 웹 한도가 갱신되지 않았습니다'};

    const usage = {};
    for (const key of ['primary', 'secondary']) {
        const window = data[key];
        const utilization = window?.utilization;
        if (!Number.isFinite(utilization) || utilization < 0 || utilization > 100)
            throw new Error('Invalid Gemini web quota');
        usage[key] = {
            utilization,
            resetLabel: typeof window.resetLabel === 'string' ? window.resetLabel.slice(0, 100) : null,
        };
    }
    return usage;
}

function parseUsage(stdout) {
    const result = JSON.parse(stdout);
    const groups = result?.command?.data?.groups;
    if (result?.status !== 'SUCCESS' || !Array.isArray(groups))
        throw new Error('Invalid Antigravity usage response');

    const buckets = groups.flatMap(group => Array.isArray(group?.buckets) ? group.buckets : []);
    return {
        primary: parseWindow(buckets.find(bucket => bucket?.id === 'gemini-5h')),
        secondary: parseWindow(buckets.find(bucket => bucket?.id === 'gemini-weekly')),
    };
}

function parseWindow(bucket) {
    const fraction = bucket?.remaining_fraction;
    if (bucket?.disabled || !Number.isFinite(fraction) || fraction < 0 || fraction > 1)
        return null;

    const reset = typeof bucket.reset_time === 'string' ? Date.parse(bucket.reset_time) : NaN;
    return {
        utilization: (1 - fraction) * 100,
        resets_at: reset > 0 ? bucket.reset_time : null,
    };
}

var GeminiUsage = class GeminiUsage {
    constructor() {
        this._request = null;
    }

    refresh(source, onResult) {
        if (this._request)
            return;

        if (source === 'web') {
            this._readWebUsage(onResult);
            return;
        }

        const localAgy = GLib.build_filenamev([GLib.get_home_dir(), '.local', 'bin', 'agy']);
        const agy = GLib.find_program_in_path('agy') ??
            (GLib.file_test(localAgy, GLib.FileTest.IS_EXECUTABLE) ? localAgy : null);
        if (!agy) {
            onResult(null);
            return;
        }

        let process;
        try {
            process = Gio.Subprocess.new([agy, 'usage', '--json'],
                Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
        } catch {
            onResult({error: 'Antigravity CLI를 실행할 수 없습니다'});
            return;
        }

        const cancellable = new Gio.Cancellable();
        const request = {process, cancellable, timeoutId: 0};
        this._request = request;
        request.timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, TIMEOUT_SECONDS, () => {
            request.timeoutId = 0;
            this.stop();
            onResult({error: 'Gemini 사용량 조회 시간이 초과되었습니다'});
            return GLib.SOURCE_REMOVE;
        });

        process.communicate_utf8_async(null, cancellable, (process, result) => {
            if (this._request !== request)
                return;

            this._request = null;
            GLib.source_remove(request.timeoutId);
            let usage;
            try {
                const [, stdout] = process.communicate_utf8_finish(result);
                if (!process.get_successful())
                    throw new Error('Antigravity usage command failed');
                usage = parseUsage(stdout);
            } catch {
                onResult({error: 'Gemini 사용량을 조회할 수 없습니다'});
                return;
            }

            onResult(usage);
        });
    }

    _readWebUsage(onResult) {
        const path = GLib.build_filenamev([GLib.get_user_cache_dir(), 'codex-antigravity-usage', 'gemini-web.json']);
        const file = Gio.File.new_for_path(path);
        const request = {cancellable: new Gio.Cancellable()};
        this._request = request;
        file.load_contents_async(request.cancellable, (file, result) => {
            if (this._request !== request)
                return;

            this._request = null;
            let usage;
            try {
                const [, contents] = file.load_contents_finish(result);
                usage = parseWebUsage(new TextDecoder('utf-8').decode(contents));
            } catch (error) {
                usage = {error: error.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND)
                    ? 'Chrome에서 Gemini 웹 한도 연결을 시작하세요'
                    : 'Gemini 웹 한도를 읽을 수 없습니다'};
            }
            onResult(usage);
        });
    }

    stop() {
        const request = this._request;
        if (!request)
            return;

        this._request = null;
        if (request.timeoutId)
            GLib.source_remove(request.timeoutId);
        request.cancellable.cancel();
        request.process?.force_exit();
    }
};

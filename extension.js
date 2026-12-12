// Local compatibility port for GNOME Shell 42 (Ubuntu 22.04).
imports.gi.versions.Soup = '2.4';
const {GLib, GObject, Gio, Soup, St, Clutter, Pango} = imports.gi;
const Cairo = imports.cairo;
const Main = imports.ui.main;
const PanelMenu = imports.ui.panelMenu;
const PopupMenu = imports.ui.popupMenu;
const ExtensionUtils = imports.misc.extensionUtils;
const Me = ExtensionUtils.getCurrentExtension();
const {GeminiUsage, mergeGeminiUsage} = Me.imports.geminiUsage;

const USAGE_API_URL = 'https://chatgpt.com/backend-api/wham/usage';
const RESET_CREDITS_API_URL = 'https://chatgpt.com/backend-api/wham/rate-limit-reset-credits';
const USAGE_SETTINGS_URL = 'https://chatgpt.com/#settings/Usage';
const GEMINI_WEB_USAGE_URL = 'https://gemini.google.com/usage';
const POPUP_COLUMN_WIDTH = 272;
const PANEL_BAR_WIDTH = 34;
const RING_SIZE = 18;
const RING_WIDTH = 3;
const FIVE_HOUR_SECONDS = 5 * 3600;
const SEVEN_DAY_SECONDS = 7 * 24 * 3600;

function severity(util) {
    // Use actual consumption: 80% used means 20% remaining.
    if (util >= 80)
        return 'usage-critical';
    if (util >= 75)
        return 'usage-high';
    return 'usage-low';
}

function severityRgb(util) {
    if (util >= 80)
        return [0.88, 0.11, 0.14];
    if (util >= 75)
        return [1.0, 0.47, 0.0];
    return [0.2, 0.82, 0.48];
}

function colorRgb(c) {
    const scale = Math.max(c.red, c.green, c.blue) > 1 ? 255 : 1;
    return [c.red / scale, c.green / scale, c.blue / scale];
}

function humanDuration(seconds, sep = ' ') {
    const s = Math.max(0, Math.floor(seconds));
    if (s < 60)
        return `${s}초`;
    const mins = Math.round(s / 60);
    if (mins < 60)
        return `${mins}분`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24)
        return `${hrs}시간${sep}${mins % 60}분`;
    const days = Math.floor(hrs / 24);
    return `${days}일${sep}${hrs % 24}시간`;
}

function resetCountdown(iso, now = Date.now()) {
    const target = Date.parse(iso ?? '');
    if (Number.isNaN(target))
        return '--:--';
    const minutes = Math.max(0, Math.ceil((target - now) / 60000));
    const hours = Math.floor(minutes / 60).toString().padStart(2, '0');
    const remainder = (minutes % 60).toString().padStart(2, '0');
    return `${hours}:${remainder}`;
}

function relativeReset(iso) {
    const target = Date.parse(iso ?? '');
    if (Number.isNaN(target))
        return '';
    const diff = target - Date.now();
    if (diff <= 0)
        return '초기화 중…';
    return `${humanDuration(diff / 1000)} 후 초기화`;
}

function expiresIn(iso) {
    const target = Date.parse(iso ?? '');
    if (Number.isNaN(target))
        return '';
    const diff = target - Date.now();
    if (diff <= 0)
        return '만료됨';
    return `${humanDuration(diff / 1000)} 후 만료`;
}

function projectedUtil(util, resetsAtIso, totalSeconds) {
    const target = Date.parse(resetsAtIso ?? '');
    if (Number.isNaN(target) || !totalSeconds)
        return util;
    const remaining = (target - Date.now()) / 1000;
    if (remaining <= 0)
        return util;
    const elapsed = totalSeconds - remaining;
    if (elapsed <= 0 || elapsed / totalSeconds < 0.05)
        return util;
    return Math.max(util, (util * totalSeconds) / elapsed);
}

function exhaustSeconds(util, resetsAtIso, totalSeconds) {
    const target = Date.parse(resetsAtIso ?? '');
    if (Number.isNaN(target) || !totalSeconds || util <= 0)
        return null;
    const remaining = (target - Date.now()) / 1000;
    if (remaining <= 0)
        return null;
    const elapsed = totalSeconds - remaining;
    if (elapsed <= 0 || elapsed / totalSeconds < 0.05)
        return null;
    const toExhaust = (elapsed * (100 - util)) / util;
    return toExhaust > 0 && toExhaust < remaining ? toExhaust : null;
}

function planLabel(value) {
    const raw = `${value ?? ''}`.trim();
    if (!raw)
        return 'CODEX';
    const normalized = raw.toLowerCase().replace(/[\s_-]/g, '');
    const known = [
        ['prolite', 'PRO X5'],
        ['pro', 'PRO X20'],
        ['plus', 'PLUS'],
        ['free', 'FREE'],
        ['max', 'MAX'],
        ['team', 'TEAM'],
        ['business', 'BUSINESS'],
        ['enterprise', 'ENT'],
        ['edu', 'EDU'],
    ];
    for (const [key, label] of known) {
        if (normalized.includes(key))
            return label;
    }
    return raw.toUpperCase();
}

class Meter {
    constructor(name) {
        this.root = new St.BoxLayout({vertical: true, style_class: 'codex-meter'});

        const row = new St.BoxLayout({
            style_class: 'codex-meter-row',
            width: POPUP_COLUMN_WIDTH,
            x_expand: false,
            x_align: Clutter.ActorAlign.START,
        });
        this._name = new St.Label({text: name, style_class: 'codex-meter-name', x_expand: true});
        this._pct = new St.Label({text: '...', style_class: 'codex-meter-pct'});
        row.add_child(this._name);
        row.add_child(this._pct);

        // A widget keeps the track width independent from the fill width.
        this._track = new St.Widget({
            style_class: 'codex-track',
            width: POPUP_COLUMN_WIDTH,
            x_expand: false,
            x_align: Clutter.ActorAlign.START,
        });
        this._fill = new St.Widget({
            style_class: 'codex-fill usage-low',
            x_expand: false,
            x_align: Clutter.ActorAlign.START,
        });
        this._track.add_child(this._fill);
        this._fillRatio = 0;

        this._caption = new St.Label({text: '', style_class: 'codex-caption'});
        this._note = new St.Label({text: '', style_class: 'codex-note'});
        this._note.clutter_text.line_wrap = true;
        this._note.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
        this._note.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;

        this.root.add_child(row);
        this.root.add_child(this._track);
        this.root.add_child(this._caption);
        this.root.add_child(this._note);
    }

    _applyFill(displayValue, caption) {
        const clamped = Math.max(0, Math.min(100, displayValue));
        this._fillRatio = clamped / 100;
        this._fill.set_width(Math.round(this._fillRatio * POPUP_COLUMN_WIDTH));
        this._caption.text = caption ?? '';
        this._caption.visible = !!caption;
    }

    setValue(util, caption, colorUtil = util, displayValue = util, displaySuffix = '사용', note = null) {
        this._pct.text = `${displayValue.toFixed(1)}% ${displaySuffix}`;
        this._applyFill(displayValue, caption);
        this._fill.style_class = `codex-fill ${severity(colorUtil)}`;
        this._note.text = note?.text ?? '';
        this._note.visible = !!note?.text;
        this._note.style_class = note?.warn ? 'codex-note codex-note-warn' : 'codex-note';
    }

    setStaleValue(caption, displayValue, displaySuffix = '사용') {
        this._pct.text = `~${displayValue.toFixed(1)}% ${displaySuffix}`;
        this._applyFill(displayValue, caption);
        this._fill.style_class = 'codex-fill codex-fill-stale';
        this._note.visible = false;
    }

    setMuted(detail = '-') {
        this._pct.text = detail;
        this._fillRatio = 0;
        this._fill.set_width(0);
        this._fill.style_class = 'codex-fill';
        this._caption.visible = false;
        this._note.visible = false;
    }

}

const Ring = GObject.registerClass(
class Ring extends St.DrawingArea {
    _init() {
        super._init({
            style_class: 'codex-ring',
            width: RING_SIZE,
            height: RING_SIZE,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._util = null;
        this._color = null;
    }

    setValue(util, colorUtil = util) {
        this._util = Math.max(0, Math.min(100, util));
        this._color = severityRgb(colorUtil);
        this.queue_repaint();
    }

    setUnknown() {
        this._util = null;
        this._color = null;
        this.queue_repaint();
    }

    vfunc_repaint() {
        const cr = this.get_context();
        const [w, h] = this.get_surface_size();
        const cx = w / 2;
        const cy = h / 2;
        const radius = Math.min(w, h) / 2 - RING_WIDTH / 2;
        const start = -Math.PI / 2;

        cr.setLineWidth(RING_WIDTH);
        cr.setLineCap(Cairo.LineCap.ROUND);

        const [fr, fg, fb] = colorRgb(this.get_theme_node().get_foreground_color());
        cr.setSourceRGBA(fr, fg, fb, 0.22);
        cr.arc(cx, cy, radius, 0, 2 * Math.PI);
        cr.stroke();

        if (this._util !== null && this._util > 0) {
            const [r, g, b] = this._color ?? severityRgb(this._util);
            cr.setSourceRGBA(r, g, b, 1);
            cr.arc(cx, cy, radius, start, start + (this._util / 100) * 2 * Math.PI);
            cr.stroke();
        }

        cr.$dispose();
    }
});

class PanelBar {
    constructor() {
        this.root = new St.Widget({
            style_class: 'codex-panel-bar',
            y_align: Clutter.ActorAlign.CENTER,
            x_expand: false,
            x_align: Clutter.ActorAlign.START,
        });
        this._fill = new St.Widget({
            style_class: 'codex-panel-bar-fill',
            x_expand: false,
            x_align: Clutter.ActorAlign.START,
        });
        this.root.add_child(this._fill);
        this._fillRatio = 0;
    }

    setValue(util, colorUtil = util) {
        const clamped = Math.max(0, Math.min(100, util));
        this._fillRatio = clamped / 100;
        this._fill.set_width(Math.round(this._fillRatio * PANEL_BAR_WIDTH));
        this._fill.style_class = `codex-panel-bar-fill ${severity(colorUtil)}`;
    }

    setUnknown() {
        this._fillRatio = 0;
        this._fill.set_width(0);
        this._fill.style_class = 'codex-panel-bar-fill';
    }

}

const CodexUsageIndicator = GObject.registerClass(
class CodexUsageIndicator extends PanelMenu.Button {
    _init(extensionPath, settings, openPreferences) {
        super._init(0.0, 'Codex Usage Indicator');

        this._extensionPath = extensionPath;
        this._settings = settings;
        this._openPreferences = openPreferences;
        this._session = this._createSession();
        this._lastUsage = null;
        this._geminiUsage = new GeminiUsage();
        this._countdownTimer = null;

        const box = new St.BoxLayout({style_class: 'codex-panel'});
        const iconPath = GLib.build_filenamev([this._extensionPath, 'codex-icon-22.png']);
        this._icon = new St.Icon({
            gicon: Gio.icon_new_for_string(iconPath),
            style_class: 'codex-panel-icon',
            icon_size: 16,
            width: 16,
            height: 16,
            y_align: Clutter.ActorAlign.CENTER,
            accessible_name: 'Codex',
        });
        this._ring = new Ring();
        this._weeklyRing = new Ring();
        this._panelBar = new PanelBar();
        this._label = new St.Label({
            text: '...',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'codex-panel-pct',
        });
        this._weeklyLabel = new St.Label({
            text: 'weekly -',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'codex-panel-pct',
        });

        box.add_child(this._icon);
        box.add_child(this._ring);
        box.add_child(this._panelBar.root);
        box.add_child(this._label);
        box.add_child(this._weeklyRing);
        box.add_child(this._weeklyLabel);
        this._createGeminiPanel(box);
        this.add_child(box);

        this._createMenu();

        this._updateDisplayMode();
        this._updateIconVisibility();
        this._updateIconStyle();
        this._updateUsageSubtitles();

        this._settingsChangedId = this._settings.connect('changed', (settings, key) => {
            if (key === 'refresh-interval') {
                this._restartTimer();
            } else if (key === 'display-mode') {
                this._updateDisplayMode();
                this._renderGemini();
            } else if (key === 'show-icon') {
                this._updateIconVisibility();
            } else if (key === 'icon-style') {
                this._updateIconStyle();
            } else if (key === 'proxy-url') {
                this._recreateSession();
            } else if (key === 'usage-display') {
                this._updateUsageSubtitles();
                this._renderFromLastUsage();
                this._renderGemini();
            } else if (key === 'gemini-source') {
                this._geminiUsage.stop();
                for (const provider of Object.values(this._geminiProviders))
                    provider.usage = null;
                this._updateUsageSubtitles();
                this._renderGemini();
                this._refreshGeminiUsage();
            } else if (key === 'show-additional-limits') {
                this._renderFromLastUsage();
            }
        });

        this.menu.connectObject('open-state-changed', (_menu, open) => {
            if (open)
                this._refreshUsage();
        }, this);

        this._refreshUsage();
        this._startTimer();
    }

    _updateDisplayMode() {
        const mode = this._settings.get_string('display-mode');
        const showPrimary = !this._isProAccount();
        this._fiveHourMeter.root.visible = showPrimary;
        this._ring.visible = showPrimary && mode === 'ring';
        this._weeklyRing.visible = mode === 'ring';
        this._panelBar.root.visible = showPrimary && (mode === 'bar' || mode === 'both');
        this._label.visible = showPrimary && (mode === 'text' || mode === 'both' || mode === 'ring');
    }

    _isProAccount() {
        return this._lastUsage?.tier?.startsWith('PRO') ?? false;
    }

    _updateIconVisibility() {
        const showIcons = this._settings.get_boolean('show-icon');
        this._icon.visible = showIcons;
        this._geminiIcon.visible = showIcons;
        this._updateGeminiPanelLabel();
    }

    _updateIconStyle() {
        const style = this._settings.get_string('icon-style');
        const desatName = 'monochrome-desaturate';
        const brightName = 'monochrome-brightness';
        for (const icon of [this._icon, this._geminiIcon]) {
            const hasEffect = icon.get_effect(desatName) !== null;
            if (style === 'monochrome' && !hasEffect) {
                icon.add_effect(new Clutter.DesaturateEffect({factor: 1.0, name: desatName}));
                const brightnessEffect = new Clutter.BrightnessContrastEffect({name: brightName});
                brightnessEffect.set_brightness_full(1, 1, 1);
                icon.add_effect(brightnessEffect);
            } else if (style !== 'monochrome' && hasEffect) {
                icon.remove_effect_by_name(desatName);
                icon.remove_effect_by_name(brightName);
            }
        }
    }

    _createSession() {
        const session = new Soup.Session({timeout: 30});
        const proxyUrl = this._settings.get_string('proxy-url').trim();

        if (proxyUrl !== '') {
            const proxyResolver = Gio.SimpleProxyResolver.new(proxyUrl, null);
            session.proxy_resolver = proxyResolver;
        }

        return session;
    }

    _recreateSession() {
        this._session?.abort();
        this._session = this._createSession();
        this._refreshUsage();
    }

    _createGeminiProviderPanel(box, {key, icon, titleText, hidePrimaryWhenEmpty = false}) {
        const panel = new St.BoxLayout({style_class: 'codex-gemini-panel', visible: false});
        if (icon)
            panel.add_child(icon);
        const titleLabel = new St.Label({
            text: titleText,
            style_class: 'codex-panel-pct',
            y_align: Clutter.ActorAlign.CENTER,
        });
        panel.add_child(titleLabel);

        const windows = [
            {key: 'primary', shortName: '5h', name: '5시간 한도'},
            {key: 'secondary', shortName: 'weekly', name: '주간 한도'},
        ];
        for (const window of windows) {
            window.ring = new Ring();
            window.bar = new PanelBar();
            window.label = new St.Label({y_align: Clutter.ActorAlign.CENTER});
            panel.add_child(window.ring);
            panel.add_child(window.bar.root);
            panel.add_child(window.label);
        }
        box.add_child(panel);
        return {key, panel, icon, titleLabel, titleText, hidePrimaryWhenEmpty, windows, usage: null};
    }

    _createGeminiPanel(box) {
        this._geminiIcon = new St.Icon({
            gicon: Gio.icon_new_for_string(GLib.build_filenamev([this._extensionPath, 'gemini-icon.png'])),
            style_class: 'codex-panel-icon',
            y_align: Clutter.ActorAlign.CENTER,
            accessible_name: 'Gemini',
        });
        this._geminiProviders = {
            web: this._createGeminiProviderPanel(box, {
                key: 'web',
                icon: this._geminiIcon,
                titleText: 'Gemini',
            }),
            antigravity: this._createGeminiProviderPanel(box, {
                key: 'antigravity',
                icon: null,
                titleText: 'CLI',
                hidePrimaryWhenEmpty: true,
            }),
        };
    }

    _createMenu() {
        const item = new PopupMenu.PopupBaseMenuItem({
            reactive: false,
            can_focus: false,
            style_class: 'codex-menu-item',
        });
        const root = new St.BoxLayout({
            vertical: true,
            style_class: 'codex-popup',
        });
        item.add_child(root);
        this.menu.addMenuItem(item);

        const layout = new Clutter.GridLayout({column_spacing: 14});
        const columns = new St.Widget({layout_manager: layout});
        root.add_child(columns);

        const codexHeading = this._createProviderHeader('Codex', this._icon.gicon);
        this._subtitle = codexHeading.subtitle;
        this._tierPill = new St.Label({
            text: 'CODEX',
            style_class: 'codex-pill',
            y_align: Clutter.ActorAlign.CENTER,
        });
        codexHeading.header.add_child(this._tierPill);
        layout.attach(codexHeading.header, 0, 0, 1, 1);

        this._fiveHourMeter = new Meter('5시간 한도');
        this._weeklyMeter = new Meter('주간 한도');
        layout.attach(this._fiveHourMeter.root, 0, 1, 1, 1);
        layout.attach(this._weeklyMeter.root, 0, 2, 1, 1);

        const codexDetails = new St.BoxLayout({vertical: true});
        layout.attach(codexDetails, 0, 3, 1, 1);

        this._additionalBox = new St.BoxLayout({vertical: true});
        this._additionalBox.visible = false;
        codexDetails.add_child(this._additionalBox);

        codexDetails.add_child(new St.Label({
            text: '보유 초기화권',
            style_class: 'codex-section-label',
        }));
        this._resetList = new St.BoxLayout({
            vertical: true,
            style_class: 'codex-reset-list',
        });
        codexDetails.add_child(this._resetList);

        this._error = new St.Label({
            text: '',
            style_class: 'codex-error',
        });
        this._error.visible = false;
        codexDetails.add_child(this._error);
        const codexAction = this._createUsageButton('Codex 사용량 페이지', USAGE_SETTINGS_URL);
        layout.attach(codexAction, 0, 4, 1, 1);

        this._attachProviderColumn(layout, this._geminiProviders.web, {
            dividerCol: 1,
            col: 2,
            heading: 'Gemini',
            gicon: this._geminiIcon.gicon,
            actionLabel: 'Gemini 웹 한도',
            actionUrl: GEMINI_WEB_USAGE_URL,
        });
        this._attachProviderColumn(layout, this._geminiProviders.antigravity, {
            dividerCol: 3,
            col: 4,
            heading: 'Antigravity CLI',
            gicon: Gio.ThemedIcon.new('utilities-terminal-symbolic'),
        });

        const footer = new St.BoxLayout({style_class: 'codex-footer'});
        this._lastUpdatedLabel = new St.Label({
            text: '불러오는 중…',
            style_class: 'codex-updated',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });
        footer.add_child(this._lastUpdatedLabel);

        const settingsButton = new St.Button({
            label: '설정',
            style_class: 'codex-footer-button',
            can_focus: true,
            reactive: true,
            track_hover: true,
        });
        settingsButton.connect('clicked', () => {
            this.menu.close();
            this._openPreferences();
        });
        footer.add_child(settingsButton);

        const refreshButton = new St.Button({
            label: '새로고침',
            style_class: 'codex-footer-button',
            can_focus: true,
            reactive: true,
            track_hover: true,
        });
        refreshButton.connect('clicked', () => this._refreshUsage());
        footer.add_child(refreshButton);
        root.add_child(footer);
    }

    _attachProviderColumn(layout, provider, {dividerCol, col, heading, gicon, actionLabel, actionUrl}) {
        provider.divider = new St.Widget({style_class: 'codex-menu-divider', visible: false});
        layout.attach(provider.divider, dividerCol, 0, 1, 5);

        const headerInfo = this._createProviderHeader(heading, gicon);
        provider.header = headerInfo.header;
        provider.subtitle = headerInfo.subtitle;
        provider.header.visible = false;
        layout.attach(provider.header, col, 0, 1, 1);

        for (const [index, window] of provider.windows.entries()) {
            window.meter = new Meter(window.name);
            window.meter.root.visible = false;
            layout.attach(window.meter.root, col, index + 1, 1, 1);
        }

        provider.status = new St.Label({
            style_class: 'codex-note', visible: false, y_align: Clutter.ActorAlign.START,
        });
        provider.status.clutter_text.line_wrap = true;
        provider.status.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
        provider.status.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
        layout.attach(provider.status, col, 3, 1, 1);

        if (actionLabel && actionUrl) {
            provider.action = this._createUsageButton(actionLabel, actionUrl);
            provider.action.visible = false;
            layout.attach(provider.action, col, 4, 1, 1);
        } else {
            provider.action = null;
        }
    }

    _createProviderHeader(name, gicon) {
        const header = new St.BoxLayout({style_class: 'codex-header', width: POPUP_COLUMN_WIDTH});
        const logo = new St.Icon({gicon, style_class: 'codex-logo', y_align: Clutter.ActorAlign.CENTER});
        const titleBox = new St.BoxLayout({vertical: true, x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        const subtitle = new St.Label({style_class: 'codex-subtitle'});
        titleBox.add_child(new St.Label({text: name, style_class: 'codex-title'}));
        titleBox.add_child(subtitle);
        header.add_child(logo);
        header.add_child(titleBox);
        return {header, subtitle};
    }

    _createUsageButton(label, url) {
        const actions = new St.BoxLayout({style_class: 'codex-actions'});
        const button = new St.Button({
            label,
            style_class: 'codex-button codex-button-primary',
            x_expand: true,
            can_focus: true,
            reactive: true,
            track_hover: true,
        });
        button.connect('clicked', () => {
            this.menu.close();
            try {
                Gio.AppInfo.launch_default_for_uri(url, null);
            } catch {
                Main.notifyError(label, '기본 브라우저에서 페이지를 열 수 없습니다');
            }
        });
        actions.add_child(button);
        return actions;
    }

    _startTimer() {
        const interval = this._settings.get_int('refresh-interval');
        this._timerId = GLib.timeout_add_seconds(
            GLib.PRIORITY_DEFAULT,
            interval,
            () => {
                this._refreshUsage();
                return GLib.SOURCE_CONTINUE;
            }
        );
    }

    _stopTimer() {
        if (this._timerId) {
            GLib.source_remove(this._timerId);
            this._timerId = null;
        }
    }

    _restartTimer() {
        this._stopTimer();
        this._startTimer();
    }

    _activeGeminiSources() {
        const setting = this._settings.get_string('gemini-source');
        if (setting === 'both')
            return ['web', 'antigravity'];
        return [setting === 'web' ? 'web' : 'antigravity'];
    }

    _refreshGeminiUsage() {
        const sources = this._activeGeminiSources();
        for (const source of sources) {
            const provider = this._geminiProviders[source];
            this._geminiUsage.refresh(source, usage => {
                if (!this._activeGeminiSources().includes(source))
                    return;
                provider.usage = mergeGeminiUsage(source, provider.usage, usage);
                this._renderGemini();
            });
        }
    }

    _refreshUsage() {
        this._refreshGeminiUsage();

        const codexHome = GLib.getenv('CODEX_HOME') ??
            GLib.build_filenamev([GLib.get_home_dir(), '.codex']);
        const authPath = GLib.build_filenamev([codexHome, 'auth.json']);

        const file = Gio.File.new_for_path(authPath);
        file.load_contents_async(null, (file, result) => {
            try {
                const [, contents] = file.load_contents_finish(result);
                const decoder = new TextDecoder('utf-8');
                const auth = JSON.parse(decoder.decode(contents));
                const tokens = auth.tokens ?? auth;
                const accessToken = tokens.access_token ?? null;
                const accountId = tokens.account_id ?? null;

                if (!accessToken) {
                    this._setUnavailableState('-', '로그인이 필요합니다');
                    this._updateLastCheckedLabel(false);
                    return;
                }

                this._fetchUsage(accessToken, accountId);
            } catch (e) {
                console.error('Codex Usage: Failed to read auth:', e.message);
                this._setUnavailableState('-', '로그인 정보를 찾을 수 없습니다');
                this._updateLastCheckedLabel(false);
            }
        });
    }

    _newApiMessage(url, accessToken, accountId) {
        const message = Soup.Message.new('GET', url);
        message.request_headers.append('Authorization', `Bearer ${accessToken}`);
        message.request_headers.append('User-Agent', 'codex-cli');
        if (accountId)
            message.request_headers.append('ChatGPT-Account-Id', accountId);
        return message;
    }

    _fetchUsage(accessToken, accountId) {
        const message = this._newApiMessage(USAGE_API_URL, accessToken, accountId);

        this._session.queue_message(
            message,
            (session, result) => {
                try {
                    const bytes = result.response_body.flatten();

                    if (message.status_code !== 200) {
                        this._setUnavailableState('!', `서버 오류 (HTTP ${message.status_code})`);
                        this._updateLastCheckedLabel(false);
                        return;
                    }

                    const decoder = new TextDecoder('utf-8');
                    const data = JSON.parse(decoder.decode(bytes.get_data()));

                    if (!data.rate_limit) {
                        this._setUnavailableState('-', '사용량 정보가 없습니다');
                        this._updateLastCheckedLabel(true);
                        return;
                    }
                    this._fetchResetCredits(accessToken, accountId, this._normalizeApiResponse(data));
                } catch (e) {
                    console.error('Codex Usage: API request failed:', e.message);
                    this._setUnavailableState('!', '사용량을 불러오지 못했습니다');
                    this._updateLastCheckedLabel(false);
                }
            }
        );
    }

    _fetchResetCredits(accessToken, accountId, usage) {
        const message = this._newApiMessage(RESET_CREDITS_API_URL, accessToken, accountId);

        this._session.queue_message(
            message,
            (session, result) => {
                try {
                    const bytes = result.response_body.flatten();
                    if (message.status_code === 200) {
                        const decoder = new TextDecoder('utf-8');
                        const data = JSON.parse(decoder.decode(bytes.get_data()));
                        usage.resetCreditDetails = (data.credits ?? [])
                            .filter(credit => credit?.status === 'available')
                            .map(credit => ({
                                title: '전체 한도 초기화권',
                                expiresAt: credit.expires_at ?? null,
                            }));
                    }
                } catch (e) {
                    console.error('Codex Usage: Reset credits request failed:', e.message);
                }
                this._render(usage);
                this._updateLastCheckedLabel(true);
            }
        );
    }

    _normalizeWindow(win) {
        if (!win)
            return null;
        return {
            utilization: this._usedPercent(win?.used_percent),
            resets_at: win?.reset_at
                ? new Date(win.reset_at * 1000).toISOString()
                : null,
        };
    }

    _normalizeApiResponse(data) {
        const rl = data.rate_limit;
        const tier = planLabel(data.plan_type ?? rl.plan ?? rl.subscription_type ?? rl.rate_limit_tier ?? rl.tier);
        const rawPrimary = rl.primary_window;
        const rawSecondary = rl.secondary_window;
        let primary = this._normalizeWindow(rawPrimary);
        let secondary = this._normalizeWindow(rawSecondary);

        // PRO accounts may expose their weekly window as primary_window.
        if (tier.startsWith('PRO') && !secondary
            && rawPrimary?.limit_window_seconds >= SEVEN_DAY_SECONDS) {
            secondary = primary;
            primary = null;
        }

        return {
            tier,
            primary,
            secondary,
            additional: (data.additional_rate_limits ?? [])
                .filter(entry => entry?.rate_limit)
                .map(entry => ({
                    name: `${entry.limit_name ?? '추가 한도'}`.toUpperCase(),
                    primary: this._normalizeWindow(entry.rate_limit.primary_window),
                    secondary: this._normalizeWindow(entry.rate_limit.secondary_window),
                })),
            resetCredits: data.rate_limit_reset_credits?.available_count ?? 0,
        };
    }

    _setUnavailableState(label, detail) {
        this._lastUsage = null;
        this._label.set_text(label);
        this._label.style_class = 'codex-panel-pct usage-high';
        this._weeklyLabel.text = 'weekly -';
        this._weeklyLabel.style_class = 'codex-panel-pct';
        this._ring.setUnknown();
        this._weeklyRing.setUnknown();
        this._panelBar.setUnknown();
        this._fiveHourMeter.setMuted(detail);
        this._weeklyMeter.setMuted('-');
        this._additionalBox.destroy_all_children();
        this._additionalBox.visible = false;
        this._setResetListEmpty('-');
        this._error.text = detail;
        this._error.visible = true;
        this._scheduleCountdown();
    }

    _render(data) {
        this._lastUsage = data;
        this._error.visible = false;
        this._tierPill.text = data.tier;

        this._applyWindow(this._fiveHourMeter, data.primary, FIVE_HOUR_SECONDS);
        this._applyWindow(this._weeklyMeter, data.secondary, SEVEN_DAY_SECONDS);
        this._renderAdditional(data);
        this._updateResetSummary(data);
        this._renderPanel();
        this._scheduleCountdown();
    }

    _renderFromLastUsage() {
        if (this._lastUsage)
            this._render(this._lastUsage);
    }

    _renderAdditional(data) {
        this._additionalBox.destroy_all_children();
        const limits = data.additional ?? [];
        this._additionalBox.visible =
            this._settings.get_boolean('show-additional-limits') && limits.length > 0;
        if (!this._additionalBox.visible)
            return;

        for (const limit of limits) {
            this._additionalBox.add_child(new St.Label({
                text: limit.name,
                style_class: 'codex-section-label',
            }));
            const fiveHour = new Meter('5시간 한도');
            const weekly = new Meter('주간 한도');
            this._applyWindow(fiveHour, limit.primary, FIVE_HOUR_SECONDS);
            this._applyWindow(weekly, limit.secondary, SEVEN_DAY_SECONDS);
            this._additionalBox.add_child(fiveHour.root);
            this._additionalBox.add_child(weekly.root);
        }
    }

    _applyWindow(meter, win, totalSeconds) {
        if (!win) {
            meter.setMuted();
            return;
        }

        const util = this._usedPercent(win.utilization);
        const proj = projectedUtil(util, win.resets_at, totalSeconds);
        const display = this._displayPercent(util);
        const displaySuffix = this._usageDisplayMode() === 'remaining' ? '남음' : '사용';
        const caption = win.resets_at ? relativeReset(win.resets_at)
            : (util > 0 ? '' : '아직 사용하지 않았습니다');

        const exhaust = exhaustSeconds(util, win.resets_at, totalSeconds);
        let note = null;
        if (exhaust !== null) {
            note = {text: `현재 속도라면 약 ${humanDuration(exhaust)} 후 소진됩니다`, warn: true};
        } else if (Math.round(proj) > Math.round(util)) {
            const pace = Math.min(100, Math.round(proj));
            let text = `현재 속도라면 초기화 전까지 약 ${pace}%를 사용합니다`;
            if (proj > 0 && proj < 75) {
                const headroom = 100 / proj;
                text += ` · 약 ${headroom >= 10 ? Math.round(headroom) : headroom.toFixed(1)}배 더 사용할 여유가 있습니다`;
            }
            note = {text, warn: severity(proj) !== 'usage-low'};
        }

        meter.setValue(util, caption, util, display, displaySuffix, note);
    }

    _addResetRow(name, value) {
        const row = new St.BoxLayout({style_class: 'codex-reset-row'});
        row.add_child(new St.Label({
            text: name,
            style_class: 'codex-reset-name',
            x_expand: true,
        }));
        row.add_child(new St.Label({
            text: value,
            style_class: 'codex-reset-time',
        }));
        this._resetList.add_child(row);
    }

    _updateResetSummary(data) {
        if (!data.resetCredits) {
            this._setResetListEmpty('보유한 초기화권이 없습니다');
            return;
        }

        this._resetList.destroy_all_children();
        const details = data.resetCreditDetails ?? [];
        if (details.length === 0) {
            this._addResetRow('보유 초기화권', `${data.resetCredits}개 사용 가능`);
            return;
        }

        for (const credit of details)
            this._addResetRow(credit.title, expiresIn(credit.expiresAt));
    }

    _setResetListEmpty(text) {
        this._resetList.destroy_all_children();
        this._resetList.add_child(new St.Label({
            text,
            style_class: 'codex-reset-empty',
        }));
    }

    _renderPanel() {
        this._updateDisplayMode();
        const primary = this._lastUsage?.primary;
        const weekly = this._lastUsage?.secondary;
        if (weekly) {
            const weeklyUtil = this._usedPercent(weekly.utilization);
            const weeklyDisplay = this._displayPercent(weeklyUtil);
            this._weeklyLabel.text = `weekly ${Math.round(weeklyDisplay)}%`;
            this._weeklyLabel.style_class = `codex-panel-pct ${severity(weeklyUtil)}`;
            this._weeklyRing.setValue(weeklyDisplay, weeklyUtil);
        } else {
            this._weeklyLabel.text = 'weekly -';
            this._weeklyLabel.style_class = 'codex-panel-pct';
            this._weeklyRing.setUnknown();
        }
        if (!primary) {
            this._label.text = '5h(--:--) -';
            this._label.style_class = 'codex-panel-pct';
            this._ring.setUnknown();
            this._panelBar.setUnknown();
            return;
        }

        const util = this._usedPercent(primary.utilization);
        const display = this._displayPercent(util);
        this._label.text = `5h(${resetCountdown(primary.resets_at)}) ${Math.round(display)}%`;
        this._label.style_class = `codex-panel-pct ${severity(util)}`;
        this._ring.setValue(display, util);
        this._panelBar.setValue(display, util);
    }

    _formatGeminiStatus(usage) {
        const base = usage?.error ?? '표시할 Gemini 한도가 없습니다';
        if (Number.isInteger(usage?.observedAt)) {
            const observed = GLib.DateTime.new_from_unix_local(usage.observedAt);
            const now = GLib.DateTime.new_now_local();
            const sameDay = observed && now && observed.format('%Y-%m-%d') === now.format('%Y-%m-%d');
            const stamp = observed?.format(sameDay ? '%H:%M:%S' : '%m/%d %H:%M:%S');
            if (stamp)
                return `${base} (마지막 확인 ${stamp})`;
        }
        return base;
    }

    _renderGemini() {
        const activeSources = new Set(this._activeGeminiSources());
        for (const provider of Object.values(this._geminiProviders))
            this._renderGeminiProvider(provider, activeSources.has(provider.key));
    }

    _renderGeminiProvider(provider, active) {
        const usage = active ? provider.usage : null;
        const isWeb = provider.key === 'web';
        provider.panel.visible = provider.header.visible = provider.divider.visible = !!usage;
        if (provider.action)
            provider.action.visible = !!usage;
        if (!usage)
            return;

        const hasQuota = !!(usage.primary || usage.secondary);
        const isStale = !!usage.stale;
        const showWindows = hasQuota || isWeb;
        provider.status.visible = !!usage.error || !hasQuota;
        const mode = this._settings.get_string('display-mode');
        const suffix = this._usageDisplayMode() === 'remaining' ? '남음' : '사용';
        this._updateProviderPanelLabel(provider);
        provider.status.text = this._formatGeminiStatus(usage);
        provider.status.style_class = (usage.error || isStale) ? 'codex-note codex-note-warn' : 'codex-note';

        for (const window of provider.windows) {
            const quota = usage[window.key];
            const skipEmptyPrimary = provider.hidePrimaryWhenEmpty && window.key === 'primary' && !quota && hasQuota;
            const visible = showWindows && !skipEmptyPrimary;
            window.ring.visible = visible && mode === 'ring';
            window.bar.root.visible = visible && (mode === 'bar' || mode === 'both');
            window.label.visible = window.meter.root.visible = visible;
            if (!visible)
                continue;

            if (!quota) {
                window.ring.setUnknown();
                window.bar.setUnknown();
                window.label.text = `${window.shortName} —`;
                window.label.style_class = 'codex-panel-pct';
                window.meter.setMuted('—');
                continue;
            }

            const util = quota.utilization;
            const display = this._displayPercent(util);
            if (isStale) {
                window.ring.setUnknown();
                window.bar.setUnknown();
                window.label.text = mode === 'bar' ? window.shortName : `${window.shortName} ~${Math.round(display)}%`;
                window.label.style_class = 'codex-panel-pct codex-panel-stale';
            } else {
                window.ring.setValue(display, util);
                window.bar.setValue(display, util);
                window.label.text = mode === 'bar' ? window.shortName : `${window.shortName} ${Math.round(display)}%`;
                window.label.style_class = `codex-panel-pct ${severity(util)}`;
            }
            const reset = quota.resets_at
                ? GLib.DateTime.new_from_iso8601(quota.resets_at, null)?.to_local()
                : null;
            const caption = quota.resetLabel ?? reset?.format('%m/%d %H:%M 초기화');
            if (isStale)
                window.meter.setStaleValue(caption, display, suffix);
            else
                window.meter.setValue(util, caption, util, display, suffix);
        }
    }

    _updateProviderPanelLabel(provider) {
        const hasWindows = !!(provider.usage?.primary || provider.usage?.secondary) || provider.key === 'web';
        if (!provider.icon) {
            provider.titleLabel.visible = true;
            provider.titleLabel.text = hasWindows ? provider.titleText : `${provider.titleText} —`;
            return;
        }
        const showIcon = provider.icon.visible;
        const providerLabel = hasWindows ? provider.titleText : `${provider.titleText} —`;
        provider.titleLabel.visible = !showIcon || !hasWindows;
        provider.titleLabel.text = showIcon ? '—' : providerLabel;
    }

    _updateGeminiPanelLabel() {
        for (const provider of Object.values(this._geminiProviders))
            this._updateProviderPanelLabel(provider);
    }

    _scheduleCountdown() {
        if (this._countdownTimer) {
            GLib.source_remove(this._countdownTimer);
            this._countdownTimer = null;
        }

        const soonest = this._soonestResetSeconds();
        if (soonest === null)
            return;

        const interval = soonest < 90 ? 1 : 30;
        this._countdownTimer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, interval, () => {
            this._countdownTimer = null;
            this._renderFromLastUsage();
            return GLib.SOURCE_REMOVE;
        });
    }

    _soonestResetSeconds() {
        let soonest = null;
        for (const win of [this._lastUsage?.primary, this._lastUsage?.secondary]) {
            if (!win?.resets_at)
                continue;
            const target = Date.parse(win.resets_at);
            if (Number.isNaN(target))
                continue;
            const seconds = (target - Date.now()) / 1000;
            if (seconds > 0 && (soonest === null || seconds < soonest))
                soonest = seconds;
        }
        return soonest;
    }

    _coercePercent(value) {
        return typeof value === 'number' && Number.isFinite(value) ? value : 0;
    }

    _usedPercent(usedPercent) {
        return Math.min(100, Math.max(0, this._coercePercent(usedPercent)));
    }

    _displayPercent(usedPercent) {
        const normalizedUsage = this._usedPercent(usedPercent);
        if (this._usageDisplayMode() === 'remaining')
            return 100 - normalizedUsage;

        return normalizedUsage;
    }

    _usageDisplayMode() {
        return this._settings.get_string('usage-display');
    }

    _updateUsageSubtitles() {
        const remaining = this._usageDisplayMode() === 'remaining';
        this._subtitle.text = remaining ? '남은 사용 가능량' : '사용한 양';
        const display = remaining ? '남은 양' : '사용한 양';
        this._geminiProviders.web.subtitle.text = `Gemini 웹 · ${display}`;
        this._geminiProviders.antigravity.subtitle.text = `Antigravity CLI · ${display}`;
    }

    _updateLastCheckedLabel(success) {
        const now = GLib.DateTime.new_now_local();
        this._lastUpdatedLabel.set_text(`${success ? '갱신' : '확인'} ${now.format('%H:%M:%S')}`);
    }

    destroy() {
        this._stopTimer();
        this._geminiUsage.stop();
        if (this._countdownTimer) {
            GLib.source_remove(this._countdownTimer);
            this._countdownTimer = null;
        }
        this.menu.disconnectObject(this);
        if (this._session) {
            this._session.abort();
            this._session = null;
        }
        if (this._settingsChangedId) {
            this._settings.disconnect(this._settingsChangedId);
            this._settingsChangedId = null;
        }
        super.destroy();
    }
});

class CodexUsageExtension {
    enable() {
        this._settings = ExtensionUtils.getSettings();
        this._indicator = new CodexUsageIndicator(
            Me.path,
            this._settings,
            () => ExtensionUtils.openPrefs()
        );
        Main.panel.addToStatusArea(Me.uuid, this._indicator);
    }

    disable() {
        this._indicator?.destroy();
        this._indicator = null;
        this._settings = null;
    }
}

function init() {
    return new CodexUsageExtension();
}

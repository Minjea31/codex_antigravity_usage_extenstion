// Local compatibility port for libadwaita 1.1 / GNOME Shell 42.
imports.gi.versions.Gtk = '4.0';
imports.gi.versions.Adw = '1';
const {Adw, Gtk, Gio} = imports.gi;
const ExtensionUtils = imports.misc.extensionUtils;

function init() {}

function fillPreferencesWindow(window) {
        const settings = ExtensionUtils.getSettings();

        const page = new Adw.PreferencesPage({
            title: 'Codex 및 Antigravity 사용량 설정',
            icon_name: 'preferences-system-symbolic',
        });
        window.add(page);

        const generalGroup = new Adw.PreferencesGroup({
            title: '일반',
            description: 'Codex와 Gemini 사용량의 갱신 방식을 설정합니다',
        });
        page.add(generalGroup);

        const refreshRow = new Adw.ActionRow({
            title: '새로고침 간격',
            subtitle: '사용량을 자동으로 갱신하는 간격(초)',
        });
        const refreshSpin = new Gtk.SpinButton({
            valign: Gtk.Align.CENTER,
            adjustment: new Gtk.Adjustment({
                lower: 10,
                upper: 600,
                step_increment: 10,
                page_increment: 60,
                value: settings.get_int('refresh-interval'),
            }),
        });
        settings.bind(
            'refresh-interval',
            refreshSpin,
            'value',
            Gio.SettingsBindFlags.DEFAULT
        );
        refreshRow.add_suffix(refreshSpin);
        refreshRow.activatable_widget = refreshSpin;
        generalGroup.add(refreshRow);

        const geminiSources = ['antigravity', 'web', 'both'];
        const currentGeminiSource = settings.get_string('gemini-source');
        const geminiSourceRow = new Adw.ComboRow({
            title: 'Gemini 한도 출처',
            subtitle: '웹 한도는 Chrome 확장 연결이 필요합니다',
            model: Gtk.StringList.new(['Antigravity CLI', 'Gemini 웹', '모두 표시 (웹 + CLI)']),
            selected: Math.max(0, geminiSources.indexOf(currentGeminiSource)),
        });
        geminiSourceRow.connect('notify::selected', () => {
            settings.set_string('gemini-source', geminiSources[geminiSourceRow.get_selected()]);
        });
        generalGroup.add(geminiSourceRow);

        const displayGroup = new Adw.PreferencesGroup({
            title: '상단 표시줄',
            description: '5시간·주간 사용 가능량의 표시 방법을 설정합니다',
        });
        page.add(displayGroup);

        const displayModeRow = new Adw.ComboRow({
            title: '표시 방식',
            subtitle: '사용량을 원형 게이지, 숫자 또는 막대로 표시합니다',
        });

        const displayModeModel = new Gtk.StringList();
        displayModeModel.append('원형 게이지 + 백분율');
        displayModeModel.append('백분율');
        displayModeModel.append('진행 막대');
        displayModeModel.append('막대 + 백분율');
        displayModeRow.set_model(displayModeModel);

        const currentMode = settings.get_string('display-mode');
        const modeIndex = currentMode === 'text' ? 1
            : currentMode === 'bar' ? 2
                : currentMode === 'both' ? 3
                    : 0;
        displayModeRow.set_selected(modeIndex);

        displayModeRow.connect('notify::selected', () => {
            const selected = displayModeRow.get_selected();
            const modes = ['ring', 'text', 'bar', 'both'];
            settings.set_string('display-mode', modes[selected]);
        });

        displayGroup.add(displayModeRow);

        const usageDisplayRow = new Adw.ComboRow({
            title: '표시할 값',
            subtitle: '남은 사용 가능량 또는 사용한 양을 표시합니다',
        });

        const usageDisplayModel = new Gtk.StringList();
        usageDisplayModel.append('사용한 양');
        usageDisplayModel.append('남은 양');
        usageDisplayRow.set_model(usageDisplayModel);

        const currentUsageDisplay = settings.get_string('usage-display');
        usageDisplayRow.set_selected(currentUsageDisplay === 'remaining' ? 1 : 0);

        usageDisplayRow.connect('notify::selected', () => {
            const selected = usageDisplayRow.get_selected();
            settings.set_string('usage-display', selected === 1 ? 'remaining' : 'used');
        });

        displayGroup.add(usageDisplayRow);

        const iconStyleRow = new Adw.ComboRow({
            title: '아이콘 색상',
            subtitle: '상단 표시줄 아이콘을 컬러 또는 단색으로 표시합니다',
        });

        const iconStyleModel = new Gtk.StringList();
        iconStyleModel.append('컬러');
        iconStyleModel.append('단색');
        iconStyleRow.set_model(iconStyleModel);

        const currentStyle = settings.get_string('icon-style');
        iconStyleRow.set_selected(currentStyle === 'monochrome' ? 1 : 0);

        iconStyleRow.connect('notify::selected', () => {
            const selected = iconStyleRow.get_selected();
            settings.set_string('icon-style', selected === 1 ? 'monochrome' : 'color');
        });

        displayGroup.add(iconStyleRow);

        const showIconRow = makeSwitchRow({
            title: '아이콘 표시',
            subtitle: '상단 표시줄에 Codex와 Gemini 아이콘을 표시합니다',
        });
        settings.bind(
            'show-icon',
            showIconRow._toggle,
            'active',
            Gio.SettingsBindFlags.DEFAULT
        );
        displayGroup.add(showIconRow);

        const menuGroup = new Adw.PreferencesGroup({
            title: '메뉴',
            description: '드롭다운 메뉴에 표시할 항목을 설정합니다',
        });
        page.add(menuGroup);

        const additionalLimitsRow = makeSwitchRow({
            title: '모델별 추가 한도 표시',
            subtitle: '모델별 한도(예: GPT-5.3-Codex-Spark)를 메뉴에 표시합니다',
        });
        settings.bind(
            'show-additional-limits',
            additionalLimitsRow._toggle,
            'active',
            Gio.SettingsBindFlags.DEFAULT
        );
        menuGroup.add(additionalLimitsRow);

        const networkGroup = new Adw.PreferencesGroup({
            title: '네트워크',
            description: 'Codex 사용량 조회에 사용할 프록시를 설정합니다',
        });
        page.add(networkGroup);

        const proxyRow = new Adw.ActionRow({title: '프록시 주소'});
        const proxyEntry = new Gtk.Entry({
            text: settings.get_string('proxy-url'),
            valign: Gtk.Align.CENTER,
            hexpand: true,
        });
        proxyEntry.connect('activate', () => {
            settings.set_string('proxy-url', proxyEntry.get_text());
        });
        proxyRow.add_suffix(proxyEntry);
        networkGroup.add(proxyRow);

        const proxyHint = new Gtk.Label({
            label: '예: http://localhost:11809 (사용하지 않으면 비워 두세요)',
            xalign: 0,
            css_classes: ['dim-label', 'caption'],
            margin_start: 12,
            margin_top: 4,
        });
        networkGroup.add(proxyHint);
    }

function makeSwitchRow(params) {
    const row = new Adw.ActionRow(params);
    const toggle = new Gtk.Switch({valign: Gtk.Align.CENTER});
    row.add_suffix(toggle);
    row.activatable_widget = toggle;
    row._toggle = toggle;
    return row;
}

// SPDX-License-Identifier: GPL-2.0-or-later
// Preferences window for Mosaic WM

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const SCHEMA_ID = 'org.gnome.shell.extensions.mosaic-wm';

// Listed in this order; titles come from the schema summaries so the two never drift.
const SHORTCUT_GROUPS = [
    ['Tiling', ['maximize-window', 'restore-window', 'tile-left', 'tile-right']],
    ['Swapping', ['swap-left', 'swap-right', 'swap-up', 'swap-down']],
    ['Resizing', ['resize-left-edge', 'resize-right-edge', 'resize-top-edge', 'resize-bottom-edge']],
];

export default class MosaicPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings(SCHEMA_ID);
        // Keeps the settings object, and with it the bindings, alive as long as the window.
        window._settings = settings;

        window.add(this._buildGeneralPage(settings));
        window.add(this._buildShortcutsPage(settings));
    }

    _buildGeneralPage(settings) {
        const page = new Adw.PreferencesPage({
            title: 'General',
            icon_name: 'preferences-system-symbolic',
        });

        const tiling = new Adw.PreferencesGroup({ title: 'Tiling' });
        page.add(tiling);

        const enabled = new Adw.SwitchRow({
            title: 'Tile windows',
            subtitle: 'Same as the Quick Settings toggle. Workspaces can still be switched on their own there.',
        });
        settings.bind('mosaic-enabled', enabled, 'active', Gio.SettingsBindFlags.DEFAULT);
        tiling.add(enabled);

        const gaps = new Adw.PreferencesGroup({ title: 'Gaps' });
        page.add(gaps);

        const gap = new Adw.SpinRow({
            title: 'Window gap',
            subtitle: 'Pixels between windows. Edge-tiled and maximized windows keep half of it from the screen edge.',
            adjustment: new Gtk.Adjustment({ lower: 0, upper: 32, step_increment: 2, page_increment: 8 }),
            snap_to_ticks: true,
        });
        settings.bind('window-gap', gap, 'value', Gio.SettingsBindFlags.DEFAULT);
        gaps.add(gap);

        const maximized = new Adw.SwitchRow({
            title: 'Gaps around maximized windows',
            subtitle: 'Reserves a strip along each screen edge, so it also shrinks the space other windows can use',
        });
        settings.bind('maximized-gaps', maximized, 'active', Gio.SettingsBindFlags.DEFAULT);
        gaps.add(maximized);

        const advanced = new Adw.PreferencesGroup({ title: 'Troubleshooting' });
        page.add(advanced);

        const debug = new Adw.SwitchRow({
            title: 'Debug logging',
            subtitle: 'Write detailed diagnostics to the system journal',
        });
        settings.bind('debug-logging', debug, 'active', Gio.SettingsBindFlags.DEFAULT);
        advanced.add(debug);

        return page;
    }

    _buildShortcutsPage(settings) {
        const page = new Adw.PreferencesPage({
            title: 'Shortcuts',
            icon_name: 'preferences-desktop-keyboard-shortcuts-symbolic',
        });

        for (const [title, keys] of SHORTCUT_GROUPS) {
            const group = new Adw.PreferencesGroup({ title });
            page.add(group);
            for (const key of keys)
                group.add(this._buildShortcutRow(settings, key));
        }
        return page;
    }

    _buildShortcutRow(settings, key) {
        const schemaKey = settings.settings_schema.get_key(key);
        const row = new Adw.ActionRow({
            title: schemaKey.get_summary(),
            activatable: true,
        });

        const accelLabel = new Adw.ShortcutLabel({ valign: Gtk.Align.CENTER });
        const disabledLabel = new Gtk.Label({ label: 'Disabled', valign: Gtk.Align.CENTER, css_classes: ['dim-label'] });
        const reset = new Gtk.Button({
            icon_name: 'edit-undo-symbolic',
            tooltip_text: 'Reset to default',
            valign: Gtk.Align.CENTER,
            css_classes: ['flat'],
        });
        row.add_suffix(accelLabel);
        row.add_suffix(disabledLabel);
        row.add_suffix(reset);

        const refresh = () => {
            const accel = settings.get_strv(key)[0] ?? '';
            accelLabel.accelerator = accel;
            accelLabel.visible = accel !== '';
            disabledLabel.visible = accel === '';
            reset.sensitive = settings.get_user_value(key) !== null;
        };
        const changedId = settings.connect(`changed::${key}`, refresh);
        row.connect('destroy', () => settings.disconnect(changedId));
        refresh();

        reset.connect('clicked', () => settings.reset(key));
        row.connect('activated', () => this._captureShortcut(row, settings, key, schemaKey.get_summary()));
        return row;
    }

    // Mirrors GNOME Settings: Esc cancels, Backspace disables, anything else needs a modifier so a
    // plain key can't swallow ordinary typing.
    _captureShortcut(parent, settings, key, title) {
        const status = new Adw.StatusPage({
            icon_name: 'preferences-desktop-keyboard-shortcuts-symbolic',
            title: 'Press the new shortcut',
            description: 'Esc to cancel, Backspace to disable',
        });
        const toolbar = new Adw.ToolbarView({ content: status });
        toolbar.add_top_bar(new Adw.HeaderBar());
        const dialog = new Adw.Dialog({ title, content_width: 420, child: toolbar });

        const controller = new Gtk.EventControllerKey({ propagation_phase: Gtk.PropagationPhase.CAPTURE });
        controller.connect('key-pressed', (_c, keyval, _keycode, state) => {
            const mask = state & Gtk.accelerator_get_default_mod_mask();
            const key_ = Gdk.keyval_to_lower(keyval);

            if (mask === 0 && key_ === Gdk.KEY_Escape) {
                dialog.close();
                return Gdk.EVENT_STOP;
            }
            if (mask === 0 && key_ === Gdk.KEY_BackSpace) {
                settings.set_strv(key, []);
                dialog.close();
                return Gdk.EVENT_STOP;
            }
            // A lone modifier is the start of a combination, not the end of one.
            if (!Gtk.accelerator_valid(key_, mask))
                return Gdk.EVENT_STOP;
            if (mask === 0) {
                status.description = 'Include Super, Ctrl or Alt. Esc to cancel, Backspace to disable';
                return Gdk.EVENT_STOP;
            }

            settings.set_strv(key, [Gtk.accelerator_name(key_, mask)]);
            dialog.close();
            return Gdk.EVENT_STOP;
        });
        dialog.add_controller(controller);
        dialog.present(parent);
    }
}

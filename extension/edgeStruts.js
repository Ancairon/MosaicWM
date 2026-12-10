// SPDX-License-Identifier: GPL-2.0-or-later
// Reserves a thin strip along every monitor edge, so Mutter's own maximize stops short of the
// screen edge. Keeping maximize native leaves is_maximized(), the titlebar toggle and app requests
// intact, where faking it would not.

import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import { setReservedEdge } from './screenEdges.js';

export class EdgeStruts {
    constructor() {
        this._actors = [];
        this._thickness = 0;
        this._monitorsChangedId = Main.layoutManager.connect('monitors-changed', () => this._rebuild());
    }

    // Returns whether the reserved area changed, i.e. whether a work-area update is on its way.
    setThickness(px) {
        if (px === this._thickness) return false;
        this._thickness = px;
        this._rebuild();
        return true;
    }

    _rebuild() {
        this._clear();
        setReservedEdge(this._thickness);
        const t = this._thickness;
        if (t <= 0) return;

        for (const m of Main.layoutManager.monitors) {
            // Each strip spans its whole edge, so the shell files it under exactly that side.
            this._add(m.x, m.y, m.width, t);
            this._add(m.x, m.y + m.height - t, m.width, t);
            this._add(m.x, m.y, t, m.height);
            this._add(m.x + m.width - t, m.y, t, m.height);
        }
    }

    _add(x, y, width, height) {
        // Non-reactive, so the pointer reaches windows and edge-drag zones underneath.
        const actor = new St.Widget({ x, y, width, height, reactive: false });
        Main.layoutManager.addChrome(actor, { affectsStruts: true });
        this._actors.push(actor);
    }

    _clear() {
        for (const actor of this._actors) {
            Main.layoutManager.removeChrome(actor);
            actor.destroy();
        }
        this._actors = [];
    }

    destroy() {
        if (this._monitorsChangedId) {
            Main.layoutManager.disconnect(this._monitorsChangedId);
            this._monitorsChangedId = 0;
        }
        this._clear();
        setReservedEdge(0);
    }
}

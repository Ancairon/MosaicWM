// SPDX-License-Identifier: GPL-2.0-or-later
// Screen-edge gaps that skip sides a panel or dock already separates from the screen edge.

// Thickness of Mosaic's own reserved screen edge (see edgeStruts.js). It shifts the work area like
// a panel does, but stands for part of the gap rather than replacing it.
let reservedEdgePx = 0;

export function setReservedEdge(px) {
    reservedEdgePx = px;
}

// The monitor whose geometry holds the area's center.
function monitorForArea(area) {
    const cx = area.x + area.width / 2;
    const cy = area.y + area.height / 2;
    const n = global.display.get_n_monitors();
    for (let i = 0; i < n; i++) {
        const g = global.display.get_monitor_geometry(i);
        if (cx >= g.x && cx < g.x + g.width && cy >= g.y && cy < g.y + g.height)
            return i;
    }
    return -1;
}

// Per side of `area`: whether a panel borders it, and how far the work area already stands off the
// screen edge there. A side of a narrower area, such as the space beside an edge tile, never touches
// the work-area edge and so reports neither. Struts of the top bar and common docks are global, so
// the active workspace's work area stands for all.
function edgeSides(area) {
    const none = { panel: false, offset: 0 };
    const result = { left: none, right: none, top: none, bottom: none };
    const monitor = monitorForArea(area);
    if (monitor < 0) return result;

    const geom = global.display.get_monitor_geometry(monitor);
    const wa = global.workspace_manager.get_active_workspace()?.get_work_area_for_monitor(monitor);
    if (!wa) return result;

    const near = (a, b) => Math.abs(a - b) <= 1;
    // Only a strut wider than our own reserved edge is a panel; ours alone is part of the gap.
    const side = (touches, offset) => !touches ? none : {
        panel: offset > reservedEdgePx + 1,
        offset,
    };
    return {
        left: side(near(area.x, wa.x), wa.x - geom.x),
        right: side(near(area.x + area.width, wa.x + wa.width), geom.x + geom.width - (wa.x + wa.width)),
        top: side(near(area.y, wa.y), wa.y - geom.y),
        bottom: side(near(area.y + area.height, wa.y + wa.height), geom.y + geom.height - (wa.y + wa.height)),
    };
}

// `area` shrunk so each side ends `gap` from the screen edge, counting space the work area already
// keeps there. Sides bordering a panel get none: the panel is the gap there.
export function insetFromScreenEdges(area, gap) {
    const s = edgeSides(area);
    const inset = ({ panel, offset }) => panel ? 0 : Math.max(0, gap - offset);
    const left = inset(s.left), right = inset(s.right);
    const top = inset(s.top), bottom = inset(s.bottom);
    return {
        x: area.x + left,
        y: area.y + top,
        width: Math.max(0, area.width - left - right),
        height: Math.max(0, area.height - top - bottom),
    };
}

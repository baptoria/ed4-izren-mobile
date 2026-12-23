// SPDX-License-Identifier: GPL-2.0-only
import './glyph-worker.js';
import {BattleLayers as Previous} from '../izren-r84/battle-worker.js';
export class BattleLayers extends Previous {
    setPriority(page, first, second) {
        const pages = this.framePriority ??= [[0,0],[0,0]];
        if (pages[page][0] !== first || pages[page][1] !== second) {
            pages[page] = [first, second];
            this.key = '';
        }
    }
    latchedFlags(page, slot, tileFlags) {
        return this.framePriority?.[page]?.[slot - 1] || tileFlags;
    }
}

// SPDX-License-Identifier: GPL-2.0-only
// Fingerprints of the two complete signatures compared by the current PC host.
const cues = [[1, 13, 3329637577, 174695120],
    [1, 50, 2806516746, 286621614],
    [1, 13, 3329637577, 1954486481],
    [1, 50, 2806516746, 70490986],
    [1, 50, 2806516746, 3122199207],
    [1, 9, 3329637577, 1816557908],
    [1, 50, 2806516746, 3019991633],
    [1, 50, 2806516746, 2468167450],
    [1, 50, 2806516746, 2227037588],
    [1, 50, 2806516746, 3901267860],
    [0, 50, 2806516746, 1443794626],
    [2, 12, 4186535520, 591394962],
    [3, 29, 2960075001, 3638481723],
    [3, 13, 4186535520, 3258527579],
    [3, 29, 2960075001, 2507473045],
    [3, 29, 559101984, 3506729193],
    [3, 29, 2960075001, 3805495650],
    [3, 29, 2960075001, 3145018622],
    [3, 29, 2960075001, 3561399784],
    [3, 29, 2960075001, 1935138705]];
function crc(bytes) {
    let v = -1;
    for (const byte of bytes) {
        v ^= byte;
        for (let b=0; b<8; ++b) v = (v >>> 1) ^ (-(v & 1) & 0xedb88320);
    }
    return (~v) >>> 0;
}
export function indexGlyphs(bytes) {
    if (bytes.length < 18 || bytes.length > 0x20000 || (bytes.length-8)%10 ||
        String.fromCharCode(...bytes.subarray(0,8)) !== 'E4GLY149') return null;
    const table = new Map();
    for (let pos=8; pos<bytes.length; pos+=10)
        table.set((bytes[pos]<<8)|bytes[pos+1],pos+2);
    return {table,bytes};
}
export function signature(index, text, speaker) {
    const out = new Uint8Array(speaker ? 64 : 128).fill(0x55);
    for (let i=0, dest=0; i<text.length && dest<=55;) {
        const first=text[i++];
        if (first<=31) break;
        const width=first>127?2:1;
        if (width===2 && i===text.length) break;
        const key=(first<<8)|(width===2?text[i++]:0);
        const offset=index.table.get(key);
        if(offset!==undefined){
            for(let n=0;n<width;n++){
                out[dest+n]=index.bytes[offset+(speaker?4:0)+n];
                if(!speaker)out[64+dest+n]=index.bytes[offset+2+n];
            }
        }
        dest+=width;
    }
    return out;
}
export function selectGlyphCue(index,scene,name,line){
    const a=crc(signature(index,name,true)), b=crc(signature(index,line,false));
    const group=scene===0x400c?1:scene===0x604b?2:[0x3c,0x3053,0x4033,0x604a].includes(scene)?3:0;
    return cues.find(([g,,x,y])=>(!g||g===group) && x===a && y===b)?.[1] ?? 0;
}
let source,index;
globalThis.izrenGlyphCue=(scene,name,line)=>{
    const blob=globalThis.izrenAssets?.glyph;
    if(source!==blob){
        source=blob;index=null;
        if(blob && blob.size<=0x20000){
            try{index=indexGlyphs(new Uint8Array(new FileReaderSync().readAsArrayBuffer(blob)));}catch{}
        }
    }
    return index?selectGlyphCue(index,scene,name,line):0;
};

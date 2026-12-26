import { thomas, gordon } from './dialogue.js';

export const exchangeIn = 166, replyIn = 172.67, replyOut = 175.23, exchangeOut = 179;
export let animated = true;
export const setAnimated = (enabled) => { animated = enabled; };
export const replyShot = (t) => t >= replyIn && t < replyOut;
export const inExchange = (t) => t >= exchangeIn && t < exchangeOut;

// The reverse angles look past the last coach. Limit camera parallax there
// so its corner cannot pass in front of Thomas's face.
export const reverseAngle = (t) => replyShot(t) ||
    thomas.some(({ start, end, reverse }) => reverse && t >= start && t < end);

// Keep the three original performances in the station exchange.
const thomasReply = [
    [173.485, 'Hurry', 0],
    [173.631, 'Hurry', 1],       // Hu-
    [173.693, 'Hurry', .85],
    [173.758, 'Spread', .91],    // -rry
    [173.813, 'Spread', .87],
    [173.900, 'Up', 1],
    [173.928, 'Up', .92],
    [174.000, 'Press', 1],       // bilabial closure
    [174.061, 'Press', 1],
    [174.157, 'Round', .97],     // your-
    [174.206, 'Round', .95],
    [174.289, 'Sibilant', 1],    // s
    [174.416, 'Sibilant', .96],
    [174.509, 'Self', 1],        // stressed vowel
    [174.563, 'Self', .96],
    [174.661, 'Tongue', .97],    // l
    [174.763, 'LipBite', 1],     // f
    [174.825, 'LipBite', 1],
    [174.999, 'LipBite', 0]
];
const gordonReply = [
    // Hold the original frown through his whistle. Let the lips lead the voice.
    [168.868, 'Hurry', 0],
    [169.013, 'Hurry', .56],
    [169.110, 'Hurry', 1],
    [169.168, 'Hurry', .95],
    [169.238, 'Hurry', .56],
    [169.294, 'Spread', .92],
    [169.408, 'Spread', 1],
    [169.496, 'Up', 1],
    [169.576, 'Up', .91],
    [169.646, 'Press', 1],
    [169.726, 'Press', 1],
    [169.828, 'Spread', .74],
    [169.949, 'Spread', .95],
    [170.092, 'Oh', .93],
    [170.188, 'You', 1],
    [170.382, 'You', .97],
    [170.518, 'You', .78],
    [170.738, 'You', 0],

    // “Don't worry.” The lip corners start to lift on the last vowel.
    [175.640, 'Tongue', 0],
    [175.792, 'Tongue', .9],
    [175.918, 'Oh', 1],
    [176.048, 'You', .86],
    [176.149, 'Tongue', .74],
    [176.242, 'You', .81],
    [176.365, 'Worry', 1],
    [176.429, 'Worry', .87],
    [176.552, 'Will', .92],
    [176.608, 'Will', .86],
    [176.806, 'Aside', .89],
    [177.270, 'Aside', 1],

    // “I ... will.” Sustain the diphthong, purse for W, then finish the L
    // against the upper teeth, settling into the smile in the next shot.
    [177.424, 'I', .94],
    [177.562, 'I', 1],
    [177.631, 'I', .83],
    [177.736, 'Will', 1],
    [177.807, 'Will', .9],
    [177.958, 'You', .90],
    [178.082, 'You', .85],
    [178.209, 'Will', 1],
    [178.300, 'Will', .93],
    [178.411, 'Finish', 1],
    [178.507, 'Finish', .94],
    [178.802, 'Smirk', 1]
];
function ease(t, a, b) {
    const x = Math.max(0, Math.min(1, (t-a)/(b-a)));
    return x*x*(3-2*x);
}

// Silence and speech share a single timeline. Keys before and after the
// dialogue hold an expression or ease it into the next moment. A zero
// weight on a mouth/brow key returns to the neutral (cross) casting.
function track(lines, channel, keys) {
    return keys.concat(lines.flatMap(line => line[channel] ?? [])).sort((a,b) => a[0]-b[0]);
}

// Time of first lid contact and total duration, in recording seconds.
// Close quickly, hold for a frame or two, then open a little more slowly.
function blinks(cues) {
    return cues.map(([contact, duration]) => ({
        start: contact - .33*duration, contact,
        release: contact + .14*duration, end: contact + .67*duration
    }));
}

const little = {
    blinks: blinks([
        [33.92,.25], [47.53,.23], [60.74,.26], [66.41,.22],
        [96.61,.26], [101.18,.23], [137.53,.28], [148.67,.24],
        [162.10,.26], [173.30,.22], [209.24,.26], [216.04,.23],
        [243.04,.24], [259.68,.22], [284.75,.26], [296.61,.29], [301.07,.27]
    ]),
    mouth: track(thomas, 'mouth', [
        [0,'Grin'], [63.78,'Grin'], [64.67,'Cheeky'], [91.62,'Cheeky'],
        [106.9,'Grin'], [112.5,'Grin'], [113.58,'SleepSmile'],
        [123.61,'SleepSmile'], [123.97,'SleepSmile',.86],
        [131.86,'Hurry',0], [140.76,'Hurry',0], [141.07,'Gasp'], [144.7,'Gasp'],
        [145.49,'Weary'], [168.76,'Weary'], [169.35,'Hurry',0],
        ...thomasReply,
        [178.67,'Hurry',0], [179.62,'Grin'], [238.8,'Grin'],
        [250.54,'Cheeky'], [251.03,'Weary'], [251.53,'Gasp'], [256.97,'Gasp'],
        [262.66,'Hurry',0], [283.46,'Hurry',0], [284.27,'Gasp'], [288.45,'Gasp'],
        [289.46,'Weary'], [303.71,'Sigh'], [304.29,'Pant'], [304.83,'Sigh'],
        [305.39,'Pant'], [306.13,'Sigh'], [314.83,'Sigh'], [315.42,'Pant'],
        [318.37,'Pant'], [319.09,'Sigh'], [319.58,'Pant'], [321.67,'Pant'],
        [322.46,'Sigh'], [323.04,'Pant'], [327.99,'Pant'], [328.85,'Sigh'],
        [329.31,'Pant'], [330.04,'Sigh'], [330.78,'Pant'], [331.8,'Sigh'],
        [332.73,'Pant'], [334.3,'Sigh'], [335.3,'Pant'], [338.9,'Sigh'],
        [340.44,'SleepSmile'], [344.92,'SleepSmile'], [345.38,'Sip'],
        [347.29,'Sip'], [347.69,'Oh',.77], [348.12,'Bright',.85], [348.89,'Grin']
    ]),
    brows: track(thomas, 'brows', [
        [0,'Pleased'], [63.89,'Pleased'], [64.53,'Impish'],
        // Numeric values are lid travel. Ease each gesture just once,
        // including the uninterrupted opening after his drink.
        [112.7,'Pleased'], [113.58,0], [123.86,0], [124.76,.40],
        [125.46,.40], [125.99,.45], [126.85,.40], [127.8,.40],
        [128.79,.16], [129.54,.40], [130.62,.40],
        [131.73,'Lift',.52], [132.37,'Scowl',.43], [140.81,'Scowl',.57],
        [141.14,'Alarm'], [144.55,'Alarm'], [145.42,'Worried'],
        [168.71,'Worried'], [169.16,'Scowl',0],
        // The double take as he answers Gordon.
        [173.21,'Lift',0], [173.49,'Lift',.92], [173.55,'Lift',.92], [173.98,'Scowl',.9],
        [174.11,'Scowl',.9], [174.34,'Scowl',.32], [174.63,'Scowl',.9],
        [178.73,'Scowl',.9], [179.43,'Pleased'], [216.04,'Pleased'],
        [216.72,'Impish'], [218.13,'Pleased'], [250.48,'Impish'], [251.14,'Alarm'],
        [262.3,'Worried'], [262.79,'Scowl',.56], [283.39,'Scowl',.56], [284.18,'Alarm'],
        [288.53,'Alarm'], [289.26,'Worried'], [304.01,'Spent'],
        [338.94,'Spent'], [340.28,'Sleeping'], [347.54,0], [348.62,'Pleased']
    ]),
    // Look towards Gordon, glance down the platform, follow him as he
    // passes, then let the eyes fall. Angles are in degrees at the pivots.
    look: [[0,-3],[69.86,-3],[73.46,-24],[88,-22],[112,-22],[113.51,0],
        [131.24,0],[132.06,-3],[161.96,-3],[162.27,19],[173.29,19],[173.39,10],
        [174.35,10],[174.44,8],[179.22,7],[209.08,7],[209.56,23],[215.7,23],[216.15,7],
        [247.44,7],[248.19,-4],[302.84,-4],[303.67,-2],[318,-2],[318.4,-20],
        [328.57,-20],[329.34,-2],[339,-2],[340.31,0],[348.28,0],[348.84,-4]],
    pitch: [[0,0],[75,0],[87,7],[111,7],[113.5,4],[130.58,4],
        [132,1],[134.73,1],[135.41,6],[247,6],[249,9],
        [302.69,9],[303.71,-3],[318,-3],[318.4,2],[328.57,2],[329.34,-3],
        [330.99,-3],[331.66,-6],[339,-6],[340.45,4],[348.11,4],[348.86,-4]],
    still: [[112,0],[113.5,1],[131.16,1],[131.88,0],[339.09,0],[340.27,1],[348.28,1],[348.83,0]]
};

const big = {
    blinks: blinks([
        [81.95,.43], [98.35,.27], [109.82,.33], [167.93,.26],
        [176.87,.29], [188.58,.26], [201.97,.28], [219.12,.25],
        [235.58,.28], [265.55,.32], [324.13,.29]
    ]),
    mouth: track(gordon, 'mouth', [
        [0,'Smirk'], [74,'Smirk'], [75.12,'Weary'], [85.25,'Weary'], [86.32,'Rest'],
        [93.37,'Rest'], [93.69,'Gasp'], [95.84,'Gasp'], [96.43,'Hurry',0],
        [109.62,'Hurry',0], [110.3,'Aside'], [111.17,'Smirk'], [113.5,'Smirk'],
        [114.1,'Hurry',0], ...gordonReply, [187.8,'Smirk'], [188.34,'Grin'],
        [192.56,'Grin'], [217.76,'Grin'], [218.49,'Hurry',0],
        [240.06,'Hurry',0],[247.41,'Hurry',0],[248.6,'Smirk'],[261.8,'Smirk'],[262.68,'Grin'],
        [271.3,'Grin'], [320.82,'Grin'], [328.64,'Grin']
    ]),
    brows: track(gordon, 'brows', [
        [0,.82,.59],[74,.82,.59],[75.11,'Heavy'],[84.94,'Heavy'],[85.55,'Drowsy'],
        [85.92,'Droop'],[86.37,'Sleeping'],[93.35,'Sleeping'],[93.43,'Droop'],
        [93.5,'Drowsy'],[93.55,'Heavy'],[93.7,'Surprise'],[95.87,'Surprise'],
        [96.11,.48,.42],[96.52,0,0,.24],[109.55,0,0,.24],[110.18,.74,.24],
        [111.15,.88,.62],[113.53,.88,.62],[114.2,0,0],[168.69,0,0],
        [169.09,0,0,.75],[169.45,0,0,.75],[169.75,0,0],[170.15,0,0,.53],
        [170.47,0,0,.53],[171.04,0,0],[175.35,0,0],[176.22,.27,.33],
        [176.48,.27,.33],[177.06,.92,.48],[177.6,.92,.48],[178.01,.36,.38],
        [178.79,.91,.76],[187.04,.91,.76],[192.59,.85,.82],[217.78,.85,.82],
        [218.54,0,0],[240.08,0,0],[247.57,0,0],[248.47,.91,.67],[262.57,.82,.75],
        [271.49,.86,.75],[320.49,.86,.75]
    ]),
    // Both calls come from the goods siding, looking across to the platform.
    look: [[0,11],[74,11],[75.1,0],[93.5,0],[93.79,21],[114,21],[115,17],
        [168.66,17],[168.81,24],[169.75,24],[170.15,28],[170.47,28],[171.04,24],
        [176.81,24],[176.94,19],[177.26,19],[177.37,24],[178.43,24],[178.74,16],
        [exchangeOut,16],[exchangeOut + .45,-11],
        [247.53,-11],[248.22,-16],[318,-16],[318.4,18]],
    pitch: [[0,7.3],[84,7.3],[85.79,10],[93.42,10],[93.74,13.3],[95.96,13.3],[96.26,7.3]]
};

// Sample the recording directly rather than integrating between frames.
// This gives identical poses on a reverse seek and after toggling modes.
function sample(keys, t, apply) {
    let a = 0, b = keys.length - 1;
    while (b - a > 1) {
        const mid = (a + b) >> 1;
        if (keys[mid][0] <= t) a = mid;
        else b = mid;
    }
    const u = ease(t, keys[a][0], keys[b][0]);
    return apply(keys[a],keys[b],u);
}

const scalar = ([,a], [,b], u) => a+(b-a)*u;
const arches = ['Left','Right'].map(side => [1,2,3].map(step => 'Arch'+side+step));
const thomasLids = [[0,'Sleeping'], [.16,'Stir'], [.40,'Waking'], [.74,'Rousing'], [.91,'Retract']];
const gordonLids = [[0,'Sleeping'], [.22,'Droop'], [.56,'Drowsy'], [.80,'Heavy']];
const alertLids = [[0,'Sleeping'], [.22,'BlinkLow'], [.56,'BlinkMid'], [.80,'BlinkHigh']];
const lidTravel = ([,key]) => typeof key === 'number' ? key : key === 'Sleeping' ? 0 : 1;

// Fixed mode holds a complete pose between the original expression cues.
// The unweighted basis is the cross expression on both engines.
const thomasPoses = {
    grin: { Grin: 1, Pleased: 1 },
    smug: { Cheeky: 1, Impish: 1 },
    sour: {},
    gasp: { Gasp: 1, Alarm: 1 },
    tired: { Weary: 1, Worried: 1 },
    doze: { SleepSmile: 1, Sleeping: 1 },
    yawn: { Yawn: 1, Waking: 1 },
    exhausted: { Pant: 1, Spent: 1 }
};
const gordonPoses = {
    grin: { Grin: 1, ArchLeft3: 1, ArchRight3: 1 },
    smug: { Smirk: 1, ArchLeft3: 1, ArchRight2: 1 },
    sour: {},
    gasp: { Gasp: 1, Surprise: 1 },
    tired: { Weary: 1, Heavy: 1 },
    doze: { Rest: 1, Sleeping: 1 }
};

// One persistent morph instance per engine. Accumulate in a scratch buffer
// and submit only changed values, so a held expression costs no blend pass.
export function performanceFor(rig, isGordon) {
    const score = isGordon ? big : little;
    const takes = isGordon ? gordon : thomas;
    const poses = isGordon ? gordonPoses : thomasPoses;
    let held = null;
    const weights = new Float32Array(rig.morph.targets.length);
    const indices = new Map(rig.morph.targets.map((target,i) => [target.name,i]));
    const lids = isGordon ? gordonLids : thomasLids;
    const channels = lids.map(([,name]) => ({ lid: indices.get(name), brow: indices.get('Brow'+name) }));
    const gaze = {};
    function add(name, value) {
        const index = indices.get(name);
        if (index === undefined) throw Error('Unknown facial shape ' + name);
        weights[index] += value;
    }
    function shape([,a,wa=1], [,b,wb=1], u) {
        add(a,wa*(1-u));
        add(b,wb*u);
    }
    // Both deliberate openings and blinks follow the same rolling edges.
    // Interpolate the distance once, without easing at intermediate shapes.
    function rollLids(arc, opening, open) {
        const i = arc.findLastIndex(([level]) => level <= opening);
        const next = arc[i+1];
        const fraction = (opening-arc[i][0])/((next?.[0] ?? 1)-arc[i][0]);
        add(arc[i][1],1-fraction);
        if (next) add(next[1],fraction);
        else if (open) add(open[1],(open[2] ?? 1)*fraction);
    }
    function blink(t) {
        const cue = score.blinks.findLast(c => c.start <= t);
        if (!cue || t >= cue.end) return;
        // Blink from the current opening, including Gordon's heavy lids
        // before his nap. Leave the acting on the brow channels intact.
        let opening = 1;
        for (let i=0; i<channels.length; i++) {
            const { lid } = channels[i];
            opening -= weights[lid]*(1-lids[i][0]);
            weights[lid] = 0;
        }
        const travel = 1-ease(t,cue.start,cue.contact)+ease(t,cue.release,cue.end);
        const arc = isGordon && opening === 1 ? alertLids : lids;
        rollLids(arc,Math.max(0,opening)*travel);
    }
    function thomasBrow(a,b,u) {
        if (typeof a[1] !== 'number' && typeof b[1] !== 'number') return shape(a,b,u);
        const amount = lidTravel(a)*(1-u) + lidTravel(b)*u;
        // The last part of the arc blends into the brows of the next
        // open expression (or leaves the previous one when closing).
        const open = typeof a[1] === 'number' ? b : a;
        rollLids(lids,amount,open);
    }
    // Gordon's eyebrows follow a curved forehead. Interpolate the height
    // first, then sample the two nearest steps along each arc.
    function arch(left, right, knit=0, strength=1) {
        add('Knit', knit*strength);
        for (let i=0; i<3; i++) {
            add(arches[0][i], Math.max(0,1-Math.abs(3*left-i-1))*strength);
            add(arches[1][i], Math.max(0,1-Math.abs(3*right-i-1))*strength);
        }
    }
    function brow(key, weight) {
        if (typeof key[1] === 'string') add(key[1],weight);
        else arch(key[1],key[2],key[3],weight);
    }
    function gordonBrow(a,b,u) {
        if (typeof a[1] === 'number' && typeof b[1] === 'number') {
            arch(scalar(a,b,u), a[2]+(b[2]-a[2])*u, (a[3] ?? 0)*(1-u)+(b[3] ?? 0)*u);
        } else {
            brow(a,1-u);
            brow(b,u);
        }
    }
    return (t, mood) => {
        if (!animated && held === mood) return null;
        weights.fill(0);
        if (animated) {
            held = null;
            sample(score.mouth,t,shape);
            sample(score.brows,t,isGordon ? gordonBrow : thomasBrow);
        } else {
            held = mood;
            for (const [name, weight] of Object.entries(poses[mood])) add(name, weight);
        }
        // Reassemble the authored sleep and yawn expressions in both modes.
        for (const { lid, brow } of channels) weights[brow] = weights[lid];
        if (animated) blink(t);
        for (let i=0; i<weights.length; i++) {
            if (weights[i] !== rig.getWeight(i)) rig.setWeight(i,weights[i]);
        }
        if (!animated) return null;
        gaze.look = sample(score.look,t,scalar);
        gaze.pitch = sample(score.pitch,t,scalar);
        gaze.motion = score.still ? 1-sample(score.still,t,scalar) : 1;
        const cue = takes.find(({start,end}) => t >= start && t < end);
        if (cue?.gaze) gaze.look += sample(cue.gaze,t,scalar)*(1-ease(t,cue.end-.32,cue.end));
        return gaze;
    };
}

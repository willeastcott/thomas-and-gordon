// All cues use seconds in the restored recording. The motion leads most
// vowels by a frame. Mouth and brow keys are independent of eye direction.
// Thomas brow keys use named shapes. Gordon's use left/right arch and knit.

// Laughter opens from a smile and never closes the lips between pulses.
function laugh(peaks, strength = 1) {
    return peaks.flatMap((time, i) => {
        const accent = i % 3 === 0 ? 1 : .9;
        const width = Math.min(.09, ((peaks[i+1] ?? time+.18)-time)*.56);
        return [[time, 'Laugh', strength*accent], [time+width, 'Grin']];
    });
}

// Thomas runs out of steam by the last few repetitions. Each pair marks
// an individual "oh" and "dear", including the breaths and the long last one.
function dear(beats) {
    return beats.flatMap(([oh, dear, power = 1]) => [
        [oh, 'Oh', power], [dear-.055, 'Tongue', .62], [dear, 'Spread', .85],
        [dear+.073, 'Sigh', power]
    ]);
}

export const thomas = [
    {
        start: 94.81, end: 107.09,
        mouth: [
            // Wake up, lazybones!
            [95.20, 'Cheeky'], [95.31, 'Who'], [95.41, 'Bright'], [95.52, 'Tongue'],
            [95.62, 'Laugh'], [95.731, 'Closed'], [95.79, 'Closed'], [95.853, 'Tongue'],
            [95.952, 'Bright'], [96.025, 'Sibilant'], [96.112, 'Grin'], [96.177, 'Closed'],
            [96.28, 'Oh'], [96.416, 'Who'], [96.504, 'Tongue'], [96.59, 'Sibilant'],
            [96.72, 'Grin'],
            ...laugh([96.936,97.09,97.24,97.40,97.56,97.72,97.87,98.02]),
            [98.27, 'Laugh'], [98.385, 'Bright'], ...laugh([98.46,98.67,98.82,99.02,99.18],.72),
            // Do some hard work for a change.
            [99.47, 'Bright'], [99.611, 'Tongue'], [99.708, 'Who'], [99.822, 'Sibilant'],
            [99.903, 'Bright'], [99.986, 'Closed'], [100.08, 'Laugh'], [100.205, 'Bright'],
            [100.27, 'Who'], [100.397, 'Hurry'], [100.492, 'Round',.68], [100.591, 'LipBite'],
            [100.714, 'Bright'], [100.849, 'Sibilant'], [100.976, 'Laugh',.9], [101.089, 'Grin'],
            [101.221, 'Tongue'], [101.318, 'Sibilant'], [101.476, 'Cheeky'],
            // You can't catch me!
            [101.647, 'Who'], [101.783, 'Laugh'], [101.92, 'Bright'], [101.994, 'Tongue'],
            [102.104, 'Laugh'], [102.202, 'Sibilant'], [102.269, 'Closed'], [102.349, 'Closed'],
            [102.425, 'Grin'], [102.578, 'Bright'], [102.716, 'Grin'],
            ...laugh([102.966,103.133,103.294,103.455,103.605,103.764,103.92]),
            [104.21, 'Grin']
        ],
        brows: [
            [95.23,'Impish'], [95.53,'Pleased'], [96.04,'Impish'], [96.46,'Impish',.77],
            [96.97,'Pleased'], [98.27,'Impish'], [99.56,'Impish',.8], [100.04,'Lift',.82],
            [100.62,'Impish'], [101.72,'Impish',.74], [102.46,'Pleased'], [104.02,'Pleased',.88]
        ],
        gaze: [[96.66,0],[96.81,7],[99.3,7],[99.46,0],[102.62,0],[103.03,20]]
    },
    {
        start: 123.89, end: 131.83,
        // Oh, dear! The breath turns into a yawn, then an exhaled "shoo".
        mouth: [
            [124.47,'Sigh',.82], [124.94,'Weary'], [125.66,'Weary'], [125.962,'Oh'],
            [126.19,'Oh'], [126.433,'Who'], [126.539,'Tongue'], [126.665,'Spread'],
            [126.891,'Sigh'], [127.102,'Weary'], [127.362,'Oh',.85], [127.654,'Sigh'],
            [127.878,'Who'], [128.166,'Oh'], [128.546,'Yawn'], [129.09,'Yawn',.97],
            [129.433,'Oh'], [129.612,'Sibilant'], [130.153,'Sibilant',.76], [130.316,'Who'],
            [130.564,'Oh',.87], [130.859,'Sigh'], [131.475,'Weary']
        ]
    },
    {
        start: 151.62, end: 155.94, reverse: true,
        // Come on! Stop dawdling! Stop dawdling!
        mouth: [
            [152.089,'Weary'], [152.297,'Hurry',.56], [152.411,'Up'], [152.545,'Press'],
            [152.67,'Oh'], [152.838,'Tongue'], [152.97,'Sibilant'], [153.091,'Tongue'],
            [153.202,'Up'], [153.314,'Press'], [153.401,'Press'], [153.484,'Tongue'],
            [153.622,'Oh'], [153.787,'Round'], [153.847,'Tongue'], [153.947,'Spread'],
            [154.082,'Tongue'], [154.213,'Sibilant'], [154.31,'Tongue'], [154.421,'Up'],
            [154.526,'Press'], [154.615,'Press'], [154.718,'Tongue'], [154.837,'Oh'],
            [154.968,'Round'], [155.051,'Tongue'], [155.185,'Spread'], [155.373,'Tongue'],
            [155.694,'Weary']
        ],
        brows: [
            [151.62,'Worried'], [152.188,'Lift'], [152.632,'Scowl',.73], [153.25,'Scowl'],
            [153.95,'Lift',.52], [154.363,'Scowl'], [155.27,'Scowl',.85], [155.82,'Worried']
        ],
        gaze: [[152.011,0],[152.189,-7],[153.89,-7],[154.05,3]]
    },
    {
        start: 239.53, end: 247.41, reverse: true,
        // Pull harder! Pull harder!
        mouth: [
            [240.15,'Grin'],
            [243.16,'Cheeky'], [243.355,'Closed'], [243.466,'Closed'],
            [243.559,'Who'], [243.66,'Tongue'], [243.775,'Laugh'], [243.944,'Laugh',.94],
            [244.051,'Bright'], [244.162,'Grin'], [244.358,'Cheeky'],
            [244.73,'Cheeky'], [244.818,'Closed'], [244.874,'Closed'], [244.967,'Who'],
            [245.063,'Tongue'], [245.174,'Laugh'], [245.37,'Laugh'], [245.5,'Bright'],
            [245.647,'Grin'], ...laugh([246.04,246.20,246.369,246.54,246.722,246.918]),
            [247.218,'Cheeky']
        ],
        brows: [
            [240.18,'Pleased'], [243.22,'Impish'], [243.73,'Pleased'], [244.28,'Impish'], [244.84,'Impish',.73],
            [245.22,'Pleased'], [245.82,'Impish'], [246.26,'Pleased'], [247.18,'Impish']
        ],
        gaze: [[242.96,0],[243.12,10],[244.5,10],[244.625,4],[245.62,4],[245.74,9]]
    },
    {
        start: 257.3, end: 262.25, reverse: true,
        // Stop! Stop! I can't keep up! You're going too fast!
        mouth: [
            [258.035,'Gasp'], [258.176,'Sibilant'], [258.27,'Tongue'],
            [258.403,'Shout'], [258.53,'Gasp'], [258.61,'Press'], [258.681,'Press'],
            [258.813,'Sigh'], [258.938,'Sibilant'], [259.019,'Tongue'], [259.147,'Shout'],
            [259.272,'Gasp'], [259.37,'Press'], [259.448,'Press'], [259.535,'Sigh'],
            [259.665,'Self'], [259.775,'Sigh'], [259.896,'Shout'], [260.067,'Tongue'],
            [260.154,'Spread'], [260.245,'Press'], [260.369,'Up'], [260.49,'Press'],
            [260.555,'Press'], [260.668,'Round'], [260.753,'Sigh'], [260.877,'Oh'],
            [260.98,'Spread'], [261.075,'Tongue'], [261.175,'Who'], [261.275,'LipBite'],
            [261.359,'Shout'], [261.536,'Shout'], [261.655,'Sibilant'], [261.751,'Tongue'],
            [261.98,'Gasp',.77], [262.22,'Weary']
        ],
        brows: [
            [257.69,'Alarm'], [258.225,'Worried',.8], [258.439,'Alarm'], [258.83,'Worried'],
            [259.16,'Alarm'], [259.55,'Worried'], [259.94,'Alarm'], [260.442,'Worried'],
            [260.98,'Worried',.88], [261.44,'Alarm'], [262.178,'Worried']
        ],
        gaze: [[258.0,0],[258.17,10],[259.61,10],[259.74,5],[261.28,5],[261.45,12]]
    },
    {
        start: 291.52, end: 303.12, reverse: true,
        mouth: [
            [291.54,'Weary'],
            ...dear([[291.74,291.938],[292.137,292.274],[292.444,292.607],[292.797,292.94],
                [293.101,293.283],[293.448,293.604],[293.779,293.949],[294.116,294.252,.87]]),
            // I shall never be the same again! Each reading has its own stress.
            [294.495,'Gasp',.84], [294.741,'Weary'], [294.953,'Up'], [295.068,'Sibilant'],
            [295.18,'Round'], [295.266,'Tongue'], [295.376,'Self'], [295.473,'LipBite'],
            [295.532,'Hurry',.78], [295.589,'Press'], [295.669,'Spread'], [295.745,'Tongue'],
            [295.86,'Sibilant'], [295.977,'Self',.86], [296.073,'Press'], [296.149,'Sigh'],
            [296.256,'Self'], [296.419,'Spread'], [296.515,'Tongue'], [296.652,'Gasp',.68],
            [296.768,'Weary'], [296.895,'Up'], [297.008,'Sibilant'], [297.11,'Round'],
            [297.219,'Tongue'], [297.341,'Self'], [297.398,'LipBite'], [297.452,'Sigh'],
            [297.511,'Press'], [297.596,'Spread'], [297.687,'Tongue'], [297.768,'Sibilant'],
            [297.91,'Self',.89], [297.977,'Press'], [298.06,'Sigh'], [298.126,'Self'],
            [298.344,'Spread'], [298.434,'Tongue'], [298.565,'Weary'],
            ...dear([[298.739,298.956],[299.14,299.304],[299.486,299.645],[299.824,299.994],
                [300.175,300.354,.89],[300.536,300.694,.88]]),
            // My wheels will be quite worn out!
            [300.878,'Press'], [300.95,'Press'], [301.07,'Self'], [301.185,'Who'],
            [301.288,'Spread'], [301.448,'Sibilant'], [301.512,'Who'], [301.587,'Tongue'],
            [301.659,'Press'], [301.729,'Spread'], [301.861,'Who'], [301.997,'Shout'],
            [302.099,'Tongue'], [302.177,'Who'], [302.299,'Gasp'], [302.409,'Tongue'],
            [302.551,'Shout'], [302.681,'Oh'], [302.776,'Tongue'], [303.033,'Pant']
        ],
        brows: [
            [291.52,'Worried'], [292.795,'Alarm',.86], [294.2,'Worried'], [295.37,'Alarm'],
            [296.325,'Worried'], [296.94,'Worried',.9], [297.369,'Alarm'], [298.357,'Worried'],
            [299.972,'Worried',.89], [301.15,'Alarm'], [301.842,'Worried'], [302.577,'Alarm',.92],
            [303.09,'Worried']
        ],
        gaze: [[292.2,0],[292.31,6],[294.42,6],[294.54,-2],[296.532,-2],[296.69,5],[300.96,5],[301.181,1]]
    },
    {
        start: 307.48, end: 314.16, reverse: true,
        // He's panting before he can get the words out. Leave room for
        // the long, silent wait between "oh" and the very last "dear".
        mouth: [
            [307.48,'Pant'], [307.8,'Sigh'], [308.076,'Pant'], [308.37,'Sigh'],
            [308.68,'Pant'], [308.978,'Sigh'], [309.263,'Pant'], [309.67,'Sigh'],
            [310.083,'Pant'], [310.289,'Sigh'],
            [310.461,'Oh'], [310.68,'Tongue'], [310.801,'Spread'], [310.939,'Sigh'],
            [311.036,'Oh'], [311.11,'Tongue'], [311.19,'Spread'], [311.293,'Sigh'],
            [311.418,'Oh'], [311.521,'Tongue'], [311.599,'Spread'], [311.742,'Sigh'],
            [311.871,'Oh'], [312.022,'Tongue'], [312.149,'Spread'], [312.281,'Sigh'],
            [312.427,'Oh',.86], [312.669,'Sigh'], [312.879,'Tongue',.74], [313.062,'Spread'],
            [313.274,'Sigh'], [313.593,'Pant'], [313.881,'Sigh'], [314.13,'Pant']
        ],
        brows: [[307.48,'Spent']],
        gaze: [[310.3,0],[310.55,-4],[312.69,-4],[312.866,1]]
    }
];

// Gordon's laugh is more contained than Thomas's. His cheeks remain high
// even on the short unstressed notes between the two stronger chuckles.
function chuckle(peaks) {
    return peaks.flatMap((time, i) => [
        [time, i%4 === 0 ? 'Laugh' : 'Broad'], [time+.091, 'Smirk']
    ]);
}

export const gordon = [
    {
        start: 186.83, end: 192.29,
        // Come on! Get in quickly, please!
        mouth: [
            [188.949,'Smirk'], [189.07,'Tongue'], [189.183,'Broad'], [189.244,'Closed'],
            [189.376,'Oh'], [189.524,'Finish'], [189.75,'Aside'], [189.96,'Aside'],
            [190.119,'Broad'], [190.21,'Tongue'], [190.34,'Will'], [190.483,'Finish'],
            [190.576,'You'], [190.673,'Will'], [190.76,'Tongue'], [190.85,'Finish'],
            [190.948,'Will'], [191.033,'Closed'], [191.078,'Closed'], [191.149,'Finish'],
            [191.277,'Will'], [191.526,'Will'], [191.757,'Bite'], [192.059,'Smirk']
        ],
        brows: [
            [188.71,.86,.75], [189.19,.67,.4], [189.53,.81,.62], [189.992,.62,.56],
            [190.35,.8,.68], [190.861,.63,.36], [191.277,1,.69], [191.924,.9,.82]
        ],
        gaze: [[188.77,0],[188.91,-8],[190.739,-8],[190.915,-2],[191.917,0]]
    },
    {
        start: 233.02, end: 239.53,
        // Come on! Come on! Let the lips relax as steam escapes.
        mouth: [
            [235.695,'Hurry',0], [235.898,'Tongue',.65], [236.091,'Up'], [236.234,'Press'],
            [236.316,'Press'], [236.49,'Heave'], [236.622,'Oh'], [236.82,'Tongue',.67],
            [237.137,'Tongue',.54], [237.256,'Bite',.85], [237.632,'Bite',.73],
            [237.823,'Bite',0], [238.057,'Tongue',.7], [238.225,'Up'], [238.399,'Press'],
            [238.493,'Press'], [238.675,'Heave'], [238.804,'Oh'], [239.06,'Tongue',.66],
            [239.342,'Tongue',.55], [239.52,'Bite',.83]
        ],
        brows: [
            [235.726,0,0], [236.125,0,0,.84], [236.416,0,0,.64], [236.753,.22,.11],
            [237.358,0,0,.55], [237.938,0,0], [238.283,0,0,.88], [238.727,0,0,.51],
            [239.34,.14,.08]
        ],
        gaze: [[235.5,0],[235.69,6],[237.44,6],[237.596,1],[238.335,1],[238.48,5]]
    },
    {
        start: 262.25, end: 271.38,
        mouth: [
            [264.03,'Smirk'],
            ...chuckle([264.22,264.382,264.548,264.713,264.881,265.04,265.192,265.349,
                265.507,265.665,265.816,265.97,266.122,266.275]),
            // Finish the last "ha" and hold the smile through the chuffing.
            [266.42,'Broad'], [266.49,'Smirk'], [269.04,'Smirk'],
            // The four "faster"s push ahead of the rhythm of the wheels.
            ...[269.234,269.566,269.883,270.206].flatMap((t, i) => [
                [t-.096,'Bite'], [t,i===0 ? 'Laugh' : 'Broad'],
                [t+.091,'Bite'], [t+.158,'Will',.94]
            ]),
            [270.568,'Smirk']
        ],
        brows: [
            [263.38,.83,.68], [264.171,.98,.79], [264.697,.78,.62], [265.542,.96,.85],
            [266.773,.72,.68], [267.332,.78,.88], [269.029,.56,.45], [269.23,.87,.68],
            [269.642,.46,.39], [270.206,.77,.57], [270.737,.98,.72]
        ],
        gaze: [[263.845,0],[264.06,5],[266.57,5],[266.72,1],[268.781,1],[269.032,12]]
    },
    {
        start: 318.4, end: 328.21,
        mouth: [
            [321.328,'Smirk'], ...chuckle([321.516,321.687,321.898,322.12]),
            // Well, little Thomas.
            [322.35,'Aside'], [322.497,'You'], [322.721,'Broad'], [322.913,'Will'],
            [323.053,'Finish'], [323.167,'Will'], [323.283,'Tongue'], [323.462,'Broad'],
            [323.535,'Closed'], [323.596,'Closed'], [323.657,'Will'], [323.771,'Bite'],
            [323.971,'Smirk'],
            // Now you know what hard work means, don't you? Hmm?
            [324.237,'Smirk'], [324.348,'Finish'], [324.484,'Broad'], [324.606,'Oh'],
            [324.713,'You'], [324.836,'Finish'], [324.949,'Oh'], [325.033,'You'],
            [325.136,'Worry'], [325.218,'Tongue'], [325.398,'Laugh'], [325.507,'Finish'],
            [325.608,'You'], [325.738,'Worry'], [325.835,'Closed'], [325.936,'Closed'],
            [326.046,'Will'], [326.23,'Finish'], [326.373,'Bite'], [326.501,'Tongue'],
            [326.668,'Oh'], [326.815,'You'], [326.965,'Will'], [327.112,'Finish'],
            [327.273,'Smirk'], [327.353,'Closed'], [327.542,'Hum'], [327.751,'Hum'],
            [328.08,'Smirk']
        ],
        brows: [
            [321.28,.9,.79], [321.533,.71,.67], [322.23,.94,.79], [322.732,.83,.43],
            [323.458,.74,.62], [324.176,1,.74], [324.64,.77,.54], [325.012,.63,.55],
            [325.321,.32,.38], [325.772,.24,.31], [326.21,.79,.51], [326.663,.97,.72],
            [327.167,.74,.44], [327.427,.73,.47], [327.698,.95,1], [328.16,.83,.89]
        ],
        gaze: [[322.31,0],[322.489,4],[324.056,4],[324.174,-4],[326.375,-4],[326.498,2],
            [327.48,2],[327.587,6]]
    }
];

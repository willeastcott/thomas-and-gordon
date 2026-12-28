import { SEMANTIC_ATTR13 } from 'playcanvas';
import { modelExtras, part, mix, range, PI, sin, cos } from './engine.js';
import { breezeTime } from './weather.js';

// Blender and the player use the same cast. Fixed poses are a single draw.
// Only the working and laughing figures need independent head pivots.
export function figure(key, parent, x = 0, y = 0, z = 0, yaw = 0, size = 1, bag = false) {
    const name = 'Person' + key[0].toUpperCase() + key.slice(1);
    const { figure: rig } = modelExtras(name);
    const body = part(name, parent, x, y, z, yaw);
    body.setLocalScale(size, size, size);
    const limbs = [];
    const person = { body, limbs, skirt: rig.skirt };
    if (rig.passenger) {
        body.tags.add('passenger');
        if (rig.skirt) body.tags.add('skirt');
        turnHead(body.render.meshInstances[0].material);
    }
    if (rig.head) {
        person.head = part(rig.head, body);
        if (rig.smile) {
            const neck = person.head.getLocalPosition();
            person.smile = part(rig.smile, person.head, -neck.x, -neck.y, -neck.z);
        }
    }
    if (rig.flag) person.flag = part(rig.flag, body);
    if (rig.leg) {
        for (const sign of [-1, 1]) {
            const leg = part(rig.leg, body);
            const arm = part(rig.arm, body);
            leg.tags.add('limb');
            arm.tags.add('limb');
            if (sign < 0) {
                for (const limb of [leg, arm]) {
                    const pivot = limb.getLocalPosition();
                    limb.setLocalScale(-1, 1, 1);
                    limb.setLocalPosition(-pivot.x, pivot.y, pivot.z);
                }
            }
            const loaded = bag && sign < 0;
            if (loaded) part(rig.bag, arm).setLocalPosition(0, 0, 0);
            limbs.push({ leg, arm, sign, loaded });
        }
    }
    return person;
}

// Both cab layouts carry a driver at the sill and a fireman by the backhead.
// The shot determines when to look back, the rig determines how far to lean.
export function footplate(tag, body) {
    const big = tag === 'G';
    const crew = part(tag + 'Crew', body);
    const rig = modelExtras(crew.name);
    const driver = part(rig.driver, crew);
    const fireman = part(rig.fireman, crew);
    const neck = driver.getLocalPosition().clone();
    return (t, onDuty, reverse) => {
        crew.enabled = onDuty;
        if (!onDuty) return;
        // Keep the driver's head just inside the sash on the straight.
        // Lean out as he turns to see past the bunker or tender.
        const lean = 0.105 * reverse + 0.022 * sin(t * 0.83);
        driver.setLocalPosition(neck.x + lean, neck.y - 0.028 * reverse, neck.z);
        driver.setLocalEulerAngles(1 + 6 * reverse + 1.5 * sin(t * 1.4), 6 + 130 * reverse + 5 * sin(t * 0.83), -4 - 10 * reverse);
        // The fireman watches the door and glances up at the controls.
        const glance = (t + (big ? 5 : 0)) % 12;
        const up = range(glance, 3, 3.8) - range(glance, 5.2, 6);
        fireman.setLocalEulerAngles(41 - 22 * up + 3 * sin(t * 1.5), (big ? 39 : 62) - 13 * up + 4 * cos(t * 0.71), -3);
    };
}

// The hats, faces and coats share a baked mesh. Turn the head above the
// collar in model space, keeping the AO, lighting and cast shadows attached.
const rigged = new Set();
function turnHead(material) {
    if (rigged.has(material)) return;
    rigged.add(material);
    material.movesVertices = true;
    material.shaderChunksVersion = '2.25';
    material.setAttribute('passengerPose', SEMANTIC_ATTR13);
    material.getShaderChunks().set('litUserDeclarationVS', `
        #ifdef INSTANCING
            attribute vec2 passengerPose;
        #else
            uniform float headTurn;
            uniform float hemSwing;
        #endif
    `);
    material.getShaderChunks().set(
        'litUserMainEndVS',
        `
        #ifdef INSTANCING
            float headTurn = passengerPose.x;
            float hemSwing = passengerPose.y;
        #endif
        if (vertex_position.y > 1.53) {
            float c = cos(headTurn), s = sin(headTurn);
            mat2 turn = mat2(c, -s, s, c);
            vec3 delta = vec3(0.0);
            delta.xz = turn * vertex_position.xz - vertex_position.xz;
            vec4 shift = dModelMatrix * vec4(delta, 0.0);
            vPositionW += shift.xyz;
            gl_Position += matrix_viewProjection * shift;
            #ifdef NORMALS
                vNormalW.xz = turn * vNormalW.xz;
            #endif
        } else if (vertex_position.y < 0.845 && hemSwing != 0.0) {
            // Follow the advancing knee on each side. Let the centre fold
            // open enough to clear both legs, without flaring at rest.
            float side = clamp(vertex_position.x / 0.094, -1.0, 1.0);
            float middle = (1.0 - abs(side)) * clamp(vertex_position.z / 0.12, -1.0, 1.0);
            float dz = (0.845 - vertex_position.y) * (middle * abs(hemSwing) - side * hemSwing);
            vec4 shift = dModelMatrix[2] * dz;
            vPositionW += shift.xyz;
            gl_Position += matrix_viewProjection * shift;
        }
    `
    );
    material.shaderChunks.wgsl.set('litUserDeclarationVS', `
        #ifdef INSTANCING
            attribute passengerPose: vec2f;
        #else
            uniform headTurn: f32;
            uniform hemSwing: f32;
        #endif
    `);
    material.shaderChunks.wgsl.set(
        'litUserMainEndVS',
        `
        #ifdef INSTANCING
            let headTurn = passengerPose.x;
            let hemSwing = passengerPose.y;
        #else
            let headTurn = uniform.headTurn;
            let hemSwing = uniform.hemSwing;
        #endif
        if (vertex_position.y > 1.53) {
            let c = cos(headTurn);
            let s = sin(headTurn);
            let turn = mat2x2f(c, -s, s, c);
            let rotated = turn * vertex_position.xz - vertex_position.xz;
            let delta = vec3f(rotated.x, 0.0, rotated.y);
            let shift = dModelMatrix * vec4f(delta, 0.0);
            output.vPositionW += shift.xyz;
            output.position += uniform.matrix_viewProjection * shift;
            #ifdef NORMALS
                let normalXZ = turn * output.vNormalW.xz;
                output.vNormalW = vec3f(normalXZ.x, output.vNormalW.y, normalXZ.y);
            #endif
        } else if (vertex_position.y < 0.845 && hemSwing != 0.0) {
            // Follow the advancing knee on each side. Let the centre fold
            // open enough to clear both legs, without flaring at rest.
            let side = clamp(vertex_position.x / 0.094, -1.0, 1.0);
            let middle = (1.0 - abs(side)) * clamp(vertex_position.z / 0.12, -1.0, 1.0);
            let dz = (0.845 - vertex_position.y) * (middle * abs(hemSwing) - side * hemSwing);
            let shift = dModelMatrix[2] * dz;
            output.vPositionW += shift.xyz;
            output.position += uniform.matrix_viewProjection * shift;
        }
    `
    );
    material.setParameter('headTurn', 0);
    material.setParameter('hemSwing', 0);
    material.update();
}

// Swing the coat about the hips. Counter-rotate both legs by the same
// amount, so the shoes stay planted when a passenger shifts their weight.
export function waitingPose({ body, limbs }, index, companion = 0) {
    const mesh = body.render.meshInstances[0];
    const facing = Math.atan2(-body.forward.x, -body.forward.z);
    const yaw = (facing * 180) / PI;
    const home = body.getLocalPosition().clone();
    const height = 0.845 * body.getLocalScale().y;
    const phase = index * 2.39;
    return (t, amount = 1) => {
        const time = breezeTime(t);
        const beat = time * (0.83 + 0.18 * cos(phase)) + phase;
        const glance = range(sin(beat), 0.19, 0.88) - range(cos(beat * 0.61 + phase), 0.56, 0.96);
        // The couple by the bench exchange a look, then notice the empty
        // road. Keep this beat on the narration even when the wind changes.
        const talk = range(t, 118.9, 119.9) - range(t, 120.68, 121.74);
        const watching = range(t, 121, 122.21) - range(t, 123.2, 124);
        let look = 0.46 * glance + 0.06 * sin(1.7 * beat);
        if (companion) {
            look = mix(look, companion * 0.61, talk);
            look = mix(look, companion * -0.75, watching);
        }
        mesh.setParameter('headTurn', amount * look);
        const lean = amount * (1.96 * sin(beat * 0.74) + 0.91 * glance);
        const c = cos((lean * PI) / 180),
            s = sin((lean * PI) / 180);
        body.setLocalPosition(
            home.x + height * s * cos(facing),
            home.y + height * (1 - c),
            home.z - height * s * sin(facing)
        );
        body.setLocalEulerAngles(0, yaw, lean);
        for (const { arm, leg, sign, loaded } of limbs) {
            leg.setLocalEulerAngles(0, 0, -lean);
            leg.setLocalPosition(0.115 * sign * c, 0.845 - sign * 0.115 * s, 0);
            const gesture = companion < 0 && sign < 0 ? 39 * talk : 0;
            const swing = loaded ? -2 : sign * 4 * sin(beat + sign) - gesture;
            arm.setLocalEulerAngles(swing * amount, 0, -lean);
        }
    };
}

// Use distance for the walking cycle so a planted shoe stays on the paving.
export function walk({ leg, sign }, beat, length, gait = 1) {
    const step = ((sign * Math.asin(sin(beat)) * length) / PI) * gait;
    const angle = Math.asin(step / 0.753);
    const lift = 0.091 * Math.max(0, -sign * cos(beat)) ** 2 * gait;
    const sole = 0.845 - 0.753 * cos(angle) - 0.056 * sin(angle) - Math.hypot(0.096 * cos(angle), 0.21 * sin(angle));
    leg.setLocalPosition(sign * 0.115, 0.845 + lift - sole, 0);
    const degrees = (angle * 180) / PI;
    leg.setLocalEulerAngles(degrees, 0, 0);
    return degrees;
}

export function swingHem({ body, skirt }, degrees) {
    if (skirt) body.render.meshInstances[0].setParameter('hemSwing', Math.tan(degrees * PI / 180));
}

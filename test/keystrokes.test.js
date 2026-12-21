import test from 'node:test';
import assert from 'node:assert/strict';
import { createKeystrokes, nearestKey, TIPS } from '../src/keystrokes.js';

const a = { name: 'a', isConnected: true }, b = { name: 'b', isConnected: true };
function replay(frames, tip = 8) {
  const detector = createKeystrokes(), typed = [];
  for (const [frame, { y = 0, z = 0, shift = 0, key = a, weight = 1, together = false, t = frame * 33 }] of frames.entries()) {
    const points = Array.from({ length: 21 }, (_, i) => ({
      x: 0, y: shift + (i === tip || (together && TIPS.includes(i)) ? y : 0), z: i === tip ? z : 0,
    }));
    const result = detector.read(points, 100, TIPS.map(() => ({ key, weight })), t);
    if (result) typed.push(result);
  }
  return typed;
}

test('estimate where the finger started, not the next row at the bottom of the stroke', () => {
  for (const tip of TIPS) {
    assert.deepEqual(replay([{}, {}, {}, { y: 22, key: b }, { y: 25, key: b }, {}, {}], tip), [a]);
  }
});

test('two quick taps towards the camera; no dwell or repeat while down', () => {
  assert.deepEqual(replay([{}, {}, { z: -24 }, { z: -27 }]), []);
  assert.deepEqual(replay([{}, {}, { z: -24 }, {}, {}, {}, { z: -22 }, {}]), [a, a]);
});

test('a lift anchors the next tap with just one hover frame at 30 fps', () => {
  assert.deepEqual(replay([{}, {}, { y: 22 }, {}, {}, { y: 22 }, {}]), [a, a]);
  assert.deepEqual(replay([{}, {}, { y: 22 }, {}, { key: b, weight: 0.6 }, { key: b, y: 22 }, { key: b }]), [a, b]);
});

test('a 15 fps camera can capture two taps with no extra frame between lift and dip', () => {
  const frames = [0, 22, 0, 22, 0].map((y, i) => ({ y, t: i * 67 }));
  assert.deepEqual(replay(frames), [a, a]);
  frames[4].key = b;
  assert.deepEqual(replay(frames), [a]);
});

test('ignore jitter, whole-hand movement, uncertain targets, tracking gaps and detached keys', () => {
  assert.deepEqual(replay([{}, { y: 3 }, { y: 6 }, {}, { shift: 45 }, { together: true, y: 25 }, {}]), []);
  assert.deepEqual(replay([{}, { key: b }, { y: 22 }, {}]), []);
  assert.deepEqual(replay([{}, {}, { y: 22 }, { t: 430 }]), []);
  const detached = { isConnected: false };
  assert.deepEqual(replay([{ key: detached }, { key: detached }, { y: 22 }, { key: detached }]), []);
  assert.deepEqual(replay([{}, {}, { y: 22 }, { key: b }]), []);
});

test('snap only within the keyboard gaps', () => {
  const boxes = [a, b].map((key, i) => ({ key, box: { left: i * 58, top: 0, width: 50, height: 50 } }));
  assert.equal(nearestKey({ x: 55, y: 25 }, boxes).key, b);
  assert.equal(nearestKey({ x: 25, y: -12 }, boxes), null);
});

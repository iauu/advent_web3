

const file = document.getElementById("file");
const audio = document.getElementById("audio");
const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");

function loadAudioFile(audioFile) {
    if (!audioFile) return;
    audio.src = URL.createObjectURL(audioFile);
}

file.addEventListener("change", () => {
    if (!file.files.length) return;

    loadAudioFile(file.files[0]);
}); // Why onchange?????

document.addEventListener("dragenter", (event) => {
    event.preventDefault();
});

document.addEventListener("dragover", (event) => {
    event.preventDefault();
    if (event.dataTransfer) {
        event.dataTransfer.dropEffect = "copy";
    }
});

document.addEventListener("drop", (event) => {
    event.preventDefault();
    const droppedFile = event.dataTransfer?.files?.[0];
    if (!droppedFile) return;

    loadAudioFile(droppedFile);
});

let audioCtx = new AudioContext();
let analyzer = audioCtx.createAnalyser();
analyzer.connect(audioCtx.destination);
analyzer.fftSize = 1024;
let data = new Uint8Array(analyzer.frequencyBinCount);
const source = audioCtx.createMediaElementSource(audio);
source.connect(analyzer);

audio.addEventListener("play", () => {
    audioCtx.resume();
})

function buildPathDiscontinue(terminate_left, terminate_right, points, tension = 1) {
    const path = new Path2D();
    const n = points.length;
    if (!n) return path;

    path.moveTo(terminate_left.x, terminate_left.y);
    path.lineTo(points[0].x, points[0].y);

    for (let i = 1; i < n - 2; i++) {
        const p0 = points[i - 1];
        const p1 = points[i];
        const p2 = points[i + 1];
        const p3 = points[i + 2];

        const cp1x = p1.x + ((p2.x - p0.x) * tension) / 6;
        const cp1y = p1.y + ((p2.y - p0.y) * tension) / 6;
        const cp2x = p2.x - ((p3.x - p1.x) * tension) / 6;
        const cp2y = p2.y - ((p3.y - p1.y) * tension) / 6;

        path.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
    }
    path.lineTo(terminate_right.x, terminate_right.y);
    return path;
}

function buildPathContinue(points, tension = 1) {
    const path = new Path2D();
    const n = points.length;
    if (n < 3) return path;

    const get = (i) => points[(i + n) % n];

    path.moveTo(points[0].x, points[0].y);

    for (let i = 0; i < n; i++) {
        const p0 = get(i - 1);
        const p1 = get(i);
        const p2 = get(i + 1);
        const p3 = get(i + 2);

        const cp1x = p1.x + ((p2.x - p0.x) * tension) / 6;
        const cp1y = p1.y + ((p2.y - p0.y) * tension) / 6;
        const cp2x = p2.x - ((p3.x - p1.x) * tension) / 6;
        const cp2y = p2.y - ((p3.y - p1.y) * tension) / 6;

        path.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
    }
    path.closePath();
    return path;
}

function normalize(audioData) {
    let arr = [];
    for (let i = 0; i < audioData.length; i++) {
        arr.push([i / audioData.length, audioData[i] / 256]);
    }
    return arr;
}

function getRad(interval) {
    return interval * 2 * Math.PI;
}

const scratch = document.createElement('canvas');

function decayCanvas(ctx, { scale = 0.985, alpha = 0.995, sat = 98 } = {}) {
    const { width, height } = ctx.canvas;

    scratch.width = width;
    scratch.height = height;
    scratch.getContext('2d').drawImage(ctx.canvas, 0, 0);

    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    ctx.filter = `saturate(${sat}%)`;
    ctx.drawImage(scratch, -width / 2, -height / 2);
    ctx.restore();
}

function canva_draw(norm, color = "#000000", rotation = 0) {
    let center = {
        x: canvas.width / 2,
        y: canvas.height / 2,
    };
    let max_radius = canvas.width / 2;
    if (canvas.height < canvas.width) {
        max_radius = canvas.height / 2;
    }

    max_radius -= 50;

    let points = [];

    for (const [interval, magnitude] of norm) {
        let rad = getRad(interval) + rotation;
        let radius = magnitude * max_radius;
        let x = center.x + Math.sin(rad) * radius;
        let y = center.y + Math.cos(rad) * radius;
        points.push({x: x, y: y});
    }
    // console.log(points);
    let path = buildPathContinue(points, 1);
    // ctx.clearRect(0, 0, canvas.width, canvas.height);
    decayCanvas(ctx);
    ctx.strokeStyle = color;
    ctx.stroke(path);
    if (i % 300 === 0) {
        console.log(norm);
        console.log(points);
        console.log(path);
    }
}

// function mag_remap(x) {
//     return (4*(x-0.5)**3 + 0.5)**1.6
// }

function mag_remap(x) {
    const b = 0.75;
    if (x > b) {
        let diff = (1 - x) / b;
        let log = -Math.log2(diff);
        let result = Math.min(b + 0.02*log, 1);
        return result;
    }
    const b2 = 0.25;
    if (x < b2) {
        let diff = x / b2;
        let log = -Math.log2(diff);
        let result = Math.max(b2 - 0.02*log, 0);
        return result;
    }
    return x;
}

function remap(norm) {
    const drawn = norm.filter(([interval]) => interval != 0);
    const span = Math.max(1, drawn.length);
    const points = drawn.map(([, magnitude], j) => [
        (j / span) ** 0.6,
        mag_remap(magnitude) / 2 + 0.5
    ]);

    if (points.length > 1) {
        const startRadius = points[0][1];
        const endRadius = points[points.length - 1][1];
        const match = startRadius > 0 ? endRadius / startRadius : 1;

        for (const point of points) {
            const t = Math.min(1, point[0] / 0.5);
            const multiplier = 1 + (match - 1) * (1 - t);
            point[1] = Math.min(1, point[1] * multiplier);
        }
    }

    return points;
}

let i = 0;

function remove_zero(data) {
    return data.filter((x => x!== 0))
}
let last = data;

function getAbsoluteDeltaSumBetween(arrA, arrB) {
    if (arrA.length !== arrB.length) {
        throw new RangeError("Uint8Arrays must have the same length");
    }
    let absDeltaSum = 0;

    for (let i = 0; i < arrA.length; i++) {
        absDeltaSum += Math.abs(arrA[i] - arrB[i]);
    }
    return absDeltaSum;
}

let max = 1;
const DELTA_WINDOW = 300;
const deltaHistory = [];

const fftSizeInput = document.getElementById("fft-size");
const fftSizeValue = document.getElementById("fft-size-value");

function applyFftSize(size) {
    analyzer.fftSize = size;
    data = new Uint8Array(analyzer.frequencyBinCount);
    last = data.slice();
    deltaHistory.length = 0;
    max = 1;
    fftSizeInput.value = Math.log2(size);
    fftSizeValue.textContent = size;
}

fftSizeInput.addEventListener("input", () => {
    applyFftSize(2 ** Number(fftSizeInput.value));
});

applyFftSize(analyzer.fftSize);

let rotation = 0;
let lastFrameTime = performance.now();

function draw(now = performance.now()) {
    const deltaTime = Math.max(0, now - lastFrameTime) / 1000;
    lastFrameTime = now;
    rotation += 0.05 * deltaTime;

    analyzer.getByteFrequencyData(data);
    let delta = getAbsoluteDeltaSumBetween(data, last);
    deltaHistory.push(delta);
    if (deltaHistory.length > DELTA_WINDOW) {
        deltaHistory.shift();
    }
    max = Math.max(1, ...deltaHistory);
    last = data.slice();
    let norm_data = normalize(remove_zero(data));
    let remapped = remap(norm_data); // No remap rn
    canva_draw(remapped, `hsl(${delta/max*360}, 100%, 50%)`, rotation);
    i++;
    requestAnimationFrame(draw);
}
draw()
"""Original procedural fixtures only. No campaign or external data."""
from pathlib import Path
from time import perf_counter
import cv2 as cv
import numpy as np

cv.setNumThreads(1)
root = Path("samples")
root.mkdir(exist_ok=True)
grid = 32
radius = int(0.15 * grid)
near = np.ones((radius * 2 + 1, radius * 2 + 1), np.uint8)
cv.setRNGSeed(7)


def sample(category, seed):
    rng = np.random.default_rng(seed)
    y = 110 + seed * 22
    lines = [[(20, y), (232, y)], [(280, y), (490, y)]]
    if category == "edifici":
        lines += [[(55, y), (55, 330), (405, 330), (405, y)]]
    elif category == "dungeon":
        lines += [[(x, y), (x, 310), (x+50, 310)] for x in (45, 154, 330, 425)]
    elif category == "caverne":
        lines += [[(x, int(rng.integers(250, 348))) for x in range(20, 490, 20)]]
    else:
        lines = [[(170, y), (232, y)], [(280, y), (331, y)]]
    truth = np.zeros((384, 512), np.uint8)
    for line in lines:
        cv.polylines(truth, [np.array(line, np.int32)], False, 255, 1)
    image = np.clip(rng.normal(208, 12, truth.shape), 0, 255).astype(np.uint8)
    for _ in range(10 + 3 * seed):
        cv.circle(image, tuple(map(int, rng.integers([0, 0], [512, 384]))),
                  int(rng.integers(3, 17)), 90, 2)
    image[cv.dilate(truth, np.ones((5, 5), np.uint8)) > 0] = 45 + 6 * seed
    cv.line(image, (233, y), (279, y), 155, 3)
    return image, truth, y


def detect(image):
    candidate = cv.threshold(image, 92, 255, cv.THRESH_BINARY_INV)[1]
    result = np.zeros_like(candidate)
    lines = cv.HoughLinesP(candidate, 1, np.pi / 180, 22,
                           minLineLength=25, maxLineGap=5)
    if lines is not None:
        for x, y, u, v in lines[:, 0]:
            cv.line(result, (x, y), (u, v), 255, 1)
    return result


print("| Caso | Gruppo | ms | Copertura % | Falsi positivi % | Porte non classificate | Passaggi indebiti |")
print("|---|---|---:|---:|---:|---:|---:|")
for category in ("dungeon", "edifici", "caverne", "aperto"):
    for seed in range(6):
        group = "taratura" if seed < 3 else "valutazione"
        name = f"{category}-{seed}"
        image, truth, y = sample(category, seed)
        assert cv.imwrite(str(root / (name + ".png")), image)
        assert cv.imwrite(str(root / (name + "-reference.png")), truth)
        start = perf_counter()
        result = detect(image)
        elapsed = (perf_counter() - start) * 1000
        covered = cv.dilate(result, near)[truth > 0] > 0
        extra = cv.dilate(truth, near)[result > 0] == 0
        leaks = sum(not result[y-5:y+6, x].any() for x in (200, 300))
        false = extra.mean() * 100 if extra.size else 0
        print(f"| {name} | {group} | {elapsed:.2f} | {covered.mean()*100:.1f} | {false:.1f} | 1 | {leaks} |")
print()
print("Tutte le categorie restano manuali. Mancano confronto Auto-Wall e tempi attivi DM.")

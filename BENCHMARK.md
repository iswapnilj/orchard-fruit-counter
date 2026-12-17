# Detector benchmark (16 Dec 2026)

Test set: 11 openly licensed photos from Wikimedia Commons (apple, citrus, oil palm), true counts set by eye.
8 clean photos with an exact count, 3 approximate (branch ~7, branch ~10, dense tree ~45).

| Model | Exact on 8 clean | Mean abs % error (11) | Notes |
|---|---|---|---|
| HSV colour counter | ~2/8 | worst | only works on single close-up fruit |
| COCO-SSD (mobilenet_v2) | 3/8 | 59% | misses most fruit on trees; palm bunches seen as banana/apple |
| OWL-ViT base-patch32 zero-shot, thr 0.15 | 4/8 | 44% | 155 MB, ~3 s/photo desktop, very threshold-sensitive; blind to oil palm |
| OWL-ViT + 2x2 / 3x3 tiling | n/a | unstable | dense tree: 0 to 141 depending on threshold; tiny apple never found |

Conclusion: no off-the-shelf model counts orchard fruit reliably. Next step is a detector trained on orchard
datasets (citrus, apple, oil palm bunches) and checked against field photos with real counts.
The app saves auto count vs corrected count per photo to measure this.

## Round 2: trained model (Dec 2026)

YOLO11n trained on the Mac mini (Apple GPU) on ~2.6k orchard photos (apple USA/Spain, mango Australia, orange/apple/mango/avocado
worldwide; Project-AgML on Hugging Face, single class "fruit"), then fine-tuned with stronger scale/colour augmentation.
Validation mAP50 0.95 (same-source data). On the 11 real photos at 960 px, conf 0.45: exact on 5/8 clean photos;
dense tree under-counted, oil palm not trained (fails). In-app results match within +/-1.
Dataset licences have NOT been reviewed: check before commercial use. Thresholds were chosen on the same 11 photos, so
these numbers are optimistic. Need 100+ field photos per crop with real counts for a proper accuracy claim.

## Round 3: oil palm model (17 Dec 2026)

Separate YOLO11n for the Palm oil crop (the orchard model keeps handling citrus / lemon / apple / other).
Fine-tuned from round 2 on 4,427 plantation frames + the orchard set, 800 px, 12 epochs on the Mac mini GPU (~55 min).

Data: "Oil palm fruit on plantations" detection set (12,301 frames of fresh fruit bunches in commercial plantations,
Central Kalimantan, Indonesia), CC-BY-4.0, via Project-AgML on Hugging Face. Source: https://doi.org/10.57760/sciencedb.12647,
paper: https://doi.org/10.1109/ACCESS.2024.3419835. Attribution required. Flower boxes dropped, every 2nd video frame used,
dataset's own train / validation / test split respected.

Held-out palm photos (1,104 frames, 2,064 bunches, avg 1.9 per photo):

| conf | exact count | within +/-1 | total error |
|---|---|---|---|
| 0.25 (app default) | 50% | 89% | -18% |
| 0.40 | 42% | 82% | -40% |
| 0.50 | 33% | 76% | -52% |

mAP50 on that split: round 2 model 0.00 (never saw palm), round 3 model 0.71. Orchard held-out mAP50 unchanged (0.949 -> 0.947).
Caveats: these frames are close-ups of 1 to 5 bunches from video, so neighbouring frames are similar; wide shots of many
bunches are untested; the model under-counts partly hidden bunches (Wikimedia test photo of one bunch high in a trunk: missed at 800 px).
On the 11-photo Wikimedia set the mixed palm+orchard model was slightly worse for apple / kumquat, which is why it is used for palm only.

## Round 4 – orchard model v4 (more fruit types, stronger augmentation)

Fine-tuned from v2 on a larger mix: the earlier orchard photos plus mango, litchi (dense, ~21 fruit/photo)
and kumquat (citrus) sets from Hugging Face (CC-BY-4.0: litchi_fruit_detection, mango_growth_detection,
fortunella_margarita_growth_detection). Date clusters were held out entirely as an unseen-crop test.
The orchard-photo datasets from Project-AgML have **not** been licence-reviewed.

| Measure (960 px) | v2 | v4 |
|---|---|---|
| Validation mAP50 (646 photos, 4 fruit types) | 0.711 | 0.868 |
| Per-photo count within ±1 (216 val photos, conf 0.25) | 54% | 71% |
| Per-photo exact count (same) | 26% | 38% |
| Unseen crop (dates) mAP50 | 0.014 | 0.040 |
| Unseen crop (dates) count within ±1 (conf 0.25) | 31% | 18% |
| 11 Wikimedia photos, single/few fruit (apple x3, orange, kumquat, clementines), conf 0.25 | 5 of 6 exact | 6 of 6 exact |

Dense citrus tree (narangi45): v2 found 8-18 fruit, v4 finds ~110-150 small fruit (hand count unknown, my
earlier "about 45" was an under-estimate; a few boxes land on grass/shadow). Truth not verified.

Takeaways: much better on the fruit it trains on; still fails on a fruit type it has never seen
(dates). Orchard default confidence is now 30%. No claim of 100% accuracy; field photos with true
counts are needed for a real accuracy figure.

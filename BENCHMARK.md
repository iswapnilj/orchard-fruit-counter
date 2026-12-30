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

## Round 5 – green citrus (not deployed)

User-supplied green citrus photos (7, hand counts approximate) were counted by v4 with ~26% average
error at conf 0.25 (large visible fruit found; small, shaded and leaf-hidden fruit missed). A v5 fine-tune
adding 1,820 green lemon/pomelo photos (InriaXagriscienceFM, CC-BY-4.0) improved the green-lemon val set
(mAP50 0.58 -> 0.70) but not the user's photos (25% vs 26%) and slightly hurt apple/kumquat test photos,
so v4 stays. Orchard default confidence lowered to 25%.

## Rounds 5–7 – green citrus and whole-tree photos (Dec 2026)

Data added: BD lemon/pomelo (CC-BY-4.0, InriaXagriscienceFM) and **CitDet** whole-tree citrus (579 photos, ~42k boxes; original repo Apache-2.0, the Kaggle mirror lists no licence – verify before commercial use).

| Model | CitDet held-out tree photos (60, tiled at native res): avg error / within 20% / corr | Green photos (7, hand counts), avg error |
|---|---|---|
| v4 (default, orchard) | 67% / 30% / 0.76 (conf 0.4) | 26% |
| v6 (+CitDet crops) | 26% / 52% / 0.90 | 48% |
| v7 (+BD green lemon, wider scale) = **Tree AI** | 26% / 53% / 0.90 | 54% |

| v8 (+Orange-on-Tree phone photos, CC-BY-4.0) = **Tree AI (current)** | 25% / 53% / 0.91 | 39% (tiled 30%) |

Finding: a single small model does not cover both close-up/large fruit and whole-tree/small fruit.
Deployed as two models: **Orchard AI** (v4, default) and **Tree AI** (v8, optional "Whole tree, far away" setting, photos, native-resolution 1280 px tiles, ~10–15 s per photo).
Not independent of tuning: thresholds were chosen on these same sets. True counts for the 7 green photos are hand counts.


## Rounds 9-10 - YOLO11s Tree AI (deployed as the whole-tree mode)
Trained a larger YOLO11s (COCO-pretrained) on all data so far: orchard, litchi, kumquat, mango, green lemon/pomelo, CitDet tree crops, Orange-on-Tree phone photos (9,830 train / 2,134 val images). Round 10 continued round 9 for 8 more epochs.

| Model | Val mAP50 | 60 CitDet tree photos (conf 0.4): avg error / within 20% | 7 green photos tiled: avg error | Speed per 960 px tile in browser |
|---|---|---|---|---|
| Round 8 (nano) | 0.855 | 25% / 53% | 30% | ~0.33 s |
| Round 9 (small) | 0.886 | 24% / 55% | 19-23% | ~1.1 s |
| **Round 10 (small), live as Tree AI** | **0.899** | **21% / 58%** | **13%** | ~1.1 s |

Caveats: thresholds were tuned on the same photos; my counts for the 7 green photos are rough hand counts; ~3x slower than the nano model, so whole-tree mode on a phone can take about a minute per photo. It still miscounts the two-kumquat and clementine-pair test photos, so the default Orchard AI (round 4 nano) stays the default for close-ups and live camera. Licences: CitDet Kaggle mirror lists none (upstream Apache-2.0); Project-AgML orchard sets not reviewed; Orange-on-Tree, BD lemon/pomelo, litchi, mango, kumquat, palm sets are CC-BY-4.0.

## Round 11 - green citrus data (not deployed)
Added the Kaggle "Citrusfruit" set (CC0; 349 photos of unripe mandarins on the tree, single fruit held against white paper, repeated 3x, plus ~1,500 ripe/ground photos) and continued round 10 for 5 epochs.

| | Round 10 (live Tree AI) | Round 11 |
|---|---|---|
| 60 tree photos, avg error (conf 0.4) | 21% | 21% |
| 7 green photos, tiled (conf 0.3 / 0.4) | 13% / 13% | 11% / 17% |
| 7 green photos, normal mode (conf 0.2) | 27% | 25% |

Differences are within noise on 7 photos, and the new green photos are single close-ups, not dense green clusters, so nothing was deployed. What would help: your own green citrus photos with true counts.

## Live / video counting (tracker), 2026-12-24

Detector accuracy is only half of a live count: the other half is counting each fruit once while the camera moves.
Measured with a simulation (`fruit-train/track/`): a hand-held camera pans across annotated CitDet tree photos, and the
"detector" is the ground truth with 20% random misses, box jitter and occasional false boxes. Error = |counted − true| / true,
averaged over 3 pan speeds × 3 detection rates (fast to slow phone).

| Tracker | Mean count error |
|---|---|
| Previous (nearest box, 4 sightings) | 70% (slow pan over-counted 2.3×; slow phone under-counted up to 89%) |
| New (camera-motion compensated, one-to-one matching, remembers off-screen fruit) | **22%** on photos not used for tuning |

This isolates the tracker. A real walk-through also has detector errors, motion blur and depth (near/far rows), so expect
worse in the orchard. It has not been measured in a real orchard. Uploaded videos are now analysed frame by frame at
5 frames per second, so the count no longer depends on phone speed and a video is no longer counted again when it loops.

## Date palm and pomegranate (2026-12-24)

One small model (YOLO11n, 640 px), trained on the open Project-AgML date cluster and pomegranate growth sets (CC BY 4.0).
Test photos are held-out rows from the same sources, so these figures are optimistic.

| Test set | Photos | mAP50 | Average count error per photo |
| --- | --- | --- | --- |
| Date palm (bunches) | 658 (includes rotated copies of the same pictures) | 0.89 | about 22% |
| Pomegranate | 699 | 0.89 | about 21% |

On a handful of unrelated photos, pomegranate flowers were sometimes counted as fruit and small distant fruit was mostly missed.

## Mango detector and ripeness indicators (2026-12-26)

Held-out rows from the same public datasets, so optimistic.

| Check | Result |
| --- | --- |
| Mango detector, average count error | about 5-8% (previous general model about 9%) |
| Palm bunch ripeness (3 grades), confident answers | 86-88% right on the first two sources, only about 55% on a third, unseen source |
| Date bunch colour stage, field photos | about 90% right when it answers for open bunches; netted bunches about 60%; brown stage untested |
| Citrus and mango skin colour | colour reading only, not measured against graded fruit |

### Palm ripeness retrain (2026-12-28)

Added a CC BY 4.0 Kaggle set (hadeemadadum, oil palm ripeness). Confident answers right: first source 87%, second 92%, third 74% (was 55% before that source was used for training, so 74% is not an unseen-source figure).

### Palm ripeness v3 (2026-12-28)

YOLO11s classifier with stronger colour augmentation, trained with the FFB set's training photos (wahyunhs, CC BY 4.0). Answers below 90% confidence are shown as "Not sure".

| Test set | Right overall, before → now | Right when it answers, before → now |
| --- | --- | --- |
| Source 1 held-out | 77 → 76% | 87 → 83% |
| Source 2 held-out | 65 → 72% | 92 → 97% |
| Source 3 held-out | 58 → 60% | 74 → 71% |
| FFB valid+test (never trained on) | 82 → 83% | 87 → 95% |
| Unlicensed set, test only (never trained on) | 72 → 77% | 91 → 94% |

### Palm-only bunch detector (2026-12-29)

The earlier palm model (mixed palm + orchard) boxed single fruitlets on close-up bunch photos. New YOLO11n, trained on plantation frames (CC BY 4.0, sciencedb 12647) and close-up photos (wahyunhs, CC BY 4.0). Held-back photos, confidence 0.25:

| Set | Count error, before → now | Within ±1, before → now |
| --- | --- | --- |
| Close-up bunches, 167 (mostly one per photo) | 4518% → 2% | 1% → 100% |
| Plantation frames, 663 bunches | 33% → 23% | 91% → 94% |

Neighbouring video frames are similar, and wide shots with many bunches are still untested.

The ripeness crops were recut with the new detector. The live grader, at 90% confidence, is now right 76-97% of the time when it answers, across six sets. A retrain on the corrected crops did no better on the two never-trained sets, so it was not shipped.

### Palm detector v3 (2026-12-29)

Added 3,407 training frames from Zenodo record 20329133 (CC BY 4.0). Confidence 0.25.

| Set | Count error, before → now | Within ±1, before → now |
| --- | --- | --- |
| Plantation frames, 663 bunches (different source from the new data) | 23% → 20% | 94% → 96% |
| Zenodo test split, 1,349 bunches (same source as the new data, so optimistic) | 24% → 22% | - |
| Close-up bunches, 167 | 2% → 1% | 100% → 100% |

A grader retrained on the same source did far better on that source, but at the same answer rate was no better on six other test sets. It was not shipped.

## Dropped fruit and end-to-end video (2026-12-30)

A simulated pan over 40 CitDet test photos, with the real detector on every frame, showed that the app counts fruit
lying on the ground. CitDet labels both (6,263 on the ground, 3,819 on the tree across the test photos). Against on-tree
fruit only, video counts were about 2x too high (median). Against all labelled fruit the total was close (0.94), but single
videos were off by 73% on average, mostly from the detector (on whole photos it found 0.29 to 0.87 of the fruit).
A camera-motion voting tracker did no better end to end and was not shipped.

New: a YOLO11n classifier (crop 6x the box) marks boxes that look dropped. Citrus and lemon only, gate 0.95.
Trained on CitDet train, tested on CitDet test at the app's image size: 93% of dropped fruit caught, 0.5% of tree fruit
wrongly marked. Same orchard and photographer as training, so optimistic. On other on-tree photos at full size it
wrongly marked 4% (apple), 2% (litchi), 0% (mango, kumquat). The user chooses whether to leave them out of the count.
Licence: the CitDet Kaggle mirror lists none (upstream repository is Apache-2.0); verify before commercial use.

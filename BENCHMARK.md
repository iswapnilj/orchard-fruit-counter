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

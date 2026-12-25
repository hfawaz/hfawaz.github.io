---
title: 'InceptionTime: Finding AlexNet for Time Series Classification'
summary: 'How we designed an ensemble of multi-scale 1D Inception networks that matches HIVE-COTE in accuracy while scaling to millions of time series.'
publishedAt: '2026-12-25'
paperId: 'ismailFawaz2020incpetionTime'
tags:
  - Time Series
  - Architecture
  - Scalability
figure:
  src: '/figures/inception-module.svg'
  width: 406
  height: 160
  alt: 'Inception module with a bottleneck, parallel convolutions of different lengths, and max pooling.'
  caption: 'Fig. 2 · Inside a 1D Inception module with bottleneck, parallel multi-scale filters, and max pooling'
  pdf: 'https://arxiv.org/pdf/1909.04939v3#page=6'
---

In computer vision, AlexNet was the inflection point that convinced the entire community that deep neural networks were not just scalable—they were the new accuracy benchmark. After finishing our 2019 deep learning review, we saw a frustrating gap in **time series classification (TSC)**: deep models like ResNet were fast and scalable, yet the highest accuracy on the UCR benchmark still belonged to **HIVE-COTE**, a massive heterogeneous ensemble of 37 classical algorithms.

There was just one problem with HIVE-COTE: it could not scale. Its training complexity grows as **O(N² · T⁴)** for a dataset of _N_ time series of length _T_. On a modest dataset of 1,500 short series (_T_ = 46), HIVE-COTE took more than **8 days** to train. On real-world telemetry or satellite imagery with millions of series, it was completely unusable.

In _InceptionTime: Finding AlexNet for Time Series Classification_ (_Data Mining and Knowledge Discovery_, 2020), we set out to close that accuracy gap without giving up deep learning's scalability.

## Designing an Inception Module for 1D Signals

ResNet's main limitation on time series is its fixed, relatively short convolutional kernels. Real-world temporal patterns do not occur at a single duration: an ECG anomaly might span a narrow spike while a seasonal crop signature or machine wear cycle unfolds across dozens of steps.

Inspired by Inception-v4 in vision, we adapted the **Inception module** specifically for 1D time series (shown in Fig. 2 above):

1. **Bottleneck layer (`1 × 1` convolution):** Before applying large temporal filters, a bottleneck layer projects a multivariate or multi-channel input down to a compact channel dimension (32 channels by default). This cuts parameter count nearly in half while mitigating overfitting on small datasets.
2. **Parallel multi-scale convolutions:** The bottleneck output feeds into three parallel 1D convolutional branches with different filter lengths—by default **40, 20, and 10** (32 filters per branch). Every module simultaneously inspects short, medium, and long temporal motifs.
3. **Parallel MaxPooling branch:** Alongside the convolutions, a sliding MaxPooling layer followed by a `1 × 1` bottleneck provides robustness to small local perturbations.
4. **Concatenation, BatchNorm, and ReLU:** All four branches are concatenated along the channel axis, normalized, and activated.

## Stacking for a Wide Receptive Field

A single Inception module is only part of the story. To capture long-range dependencies across a time series, we stacked **6 Inception modules** into two residual blocks (adding shortcut connections every 3 modules to preserve gradient flow), followed by **Global Average Pooling** and a softmax layer.

Because 1D time series have one fewer spatial dimension than 2D images, we could safely use filters up to ten times longer than vision architectures—expanding the network's **receptive field** dramatically across depth.

<figure class="article-figure">
  <div class="article-figure-frame">
    <img src="/figures/receptive-field.svg" width="338" height="161" alt="Diagram showing how stacking a second 1D convolutional layer widens the receptive field over the input time series compared to the first layer." />
  </div>
  <figcaption>
    <a href="https://arxiv.org/pdf/1909.04939v3#page=7">Fig. 3 · How stacking 1D convolutional layers expands the temporal receptive field ↗</a>
  </figcaption>
</figure>

## Why Ensembling 5 Models Matters

While analyzing individual Inception networks on the UCR archive, we noticed something critical: a single network could achieve remarkably high accuracy on one random seed and stumble slightly on another, especially on smaller datasets where optimization landscapes are noisy.

Rather than chasing fragile regularization tricks, **InceptionTime** ensembles **5 independently initialized Inception networks** and averages their predicted class probabilities.

That simple design choice had an outsized impact:

- **Lower variance:** Averaging five seeds smooths out the high standard deviation inherent to training deep networks on small datasets.
- **Zero extra architectural complexity:** All five members share the exact same architecture and hyperparameters—no heterogeneous meta-ensemble tuning required.
- **Trivial parallelism:** Each network trains independently on a GPU.

## Matching HIVE-COTE—at Millions-Scale

We evaluated InceptionTime across the **85 UCR benchmark datasets** and compared it against HIVE-COTE, ResNet(5), and other leading TSC methods. Two results defined the paper:

1. **State-of-the-art accuracy:** Across the 85 UCR datasets, InceptionTime matched HIVE-COTE with a Win/Tie/Loss of **40 / 6 / 39** (`p > 0.5`, no statistically significant difference), while significantly outperforming an ensemble of five ResNets (**54 / 8 / 23**, `p < 0.01`).

<figure class="article-figure">
  <div class="article-figure-frame">
    <img src="/figures/inception-vs-hivecote.svg" width="291" height="229" alt="Pairwise scatter plot comparing InceptionTime and HIVE-COTE accuracy across 85 UCR datasets, showing Win/Tie/Loss of 40/6/39 with p-value greater than 0.5." />
  </div>
  <figcaption>
    <a href="https://arxiv.org/pdf/1909.04939v3#page=10">Fig. 6 · Pairwise accuracy across 85 UCR datasets: InceptionTime vs. HIVE-COTE (40 wins, 6 ties, 39 losses) ↗</a>
  </figcaption>
</figure>

2. **Orders-of-magnitude scalability:** Where HIVE-COTE required over 8 days on 1,500 short series, InceptionTime trained in roughly an hour—and scaled cleanly to **8 million** time series in 13 hours. On the **Satellite Image Time Series (SITS)** dataset, InceptionTime keeps improving as training set size climbs past 100,000 series, well past the point where HIVE-COTE becomes computationally infeasible.

<figure class="article-figure">
  <div class="article-figure-frame">
    <img src="/figures/inception-sits-accuracy.svg" width="308" height="238" alt="Accuracy curves on the Satellite Image Time Series (SITS) dataset showing HIVE-COTE stopping around 1,500 training series while InceptionTime scales past 100,000 series and continues gaining accuracy." />
  </div>
  <figcaption>
    <a href="https://arxiv.org/pdf/1909.04939v3#page=12">Fig. 9 · Accuracy vs. training set size on SITS: InceptionTime keeps scaling well beyond HIVE-COTE's computational limit ↗</a>
  </figcaption>
</figure>

## What Our Sensitivity Study Revealed

We also ran an extensive ablation study on depth, filter length, bottleneck usage, and ensemble size. A few findings stood out for anyone adapting InceptionTime to their own data:

- **Receptive field length is the biggest lever.** Increasing filter lengths helps substantially on datasets with long discriminative patterns, up to a saturation point.
- **Depth pays off on longer series.** Adding modules widens the receptive field needed for long inputs, and residual shortcuts guard against overfitting on small shapelet-driven datasets like `ShapeletSim`.
- **The bottleneck layer is nearly free regularization.** It cuts parameters nearly in half while keeping accuracy intact.
- **Ensembling saturates quickly.** Moving from 1 model to 5 delivers the bulk of the gain; going beyond 5 yields diminishing returns relative to compute cost.

## Legacy and Adoption

Years later, InceptionTime remains one of the standard deep learning baselines in time series libraries (including `sktime`, `tsai`, and `aeon`) and is widely used in remote sensing, healthcare, and industrial monitoring. Its durability comes down to one principle: combine multi-scale receptive fields, residual connections, and simple ensembling so the model works reliably across both small benchmarks and million-scale production datasets.

You can read the full [paper PDF](https://arxiv.org/pdf/1909.04939.pdf) or run the reference implementation in the [InceptionTime repository](https://github.com/hfawaz/InceptionTime).

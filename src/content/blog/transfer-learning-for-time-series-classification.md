---
title: 'Transfer Learning for Time Series Classification: When Pre-Training Helps—and When It Hurts'
summary: 'What we discovered by training 7,140 transfer learning models across 85 UCR datasets, and how Dynamic Time Warping guides source selection to avoid negative transfer.'
publishedAt: '2026-12-25'
paperId: 'IsmailFawaz2018transfer'
tags:
  - Time Series
  - Transfer Learning
  - Dynamic Time Warping
figure:
  src: '/figures/transfer-pipeline.svg'
  width: 260
  height: 120
  alt: 'Transfer learning workflow: pre-training a neural network on a source time series dataset (Car), copying the learned weights, and fine-tuning on a target dataset (CBF).'
  caption: 'Fig. 2 · Pre-training on a source dataset (Car) and fine-tuning copied weights on a target dataset (CBF)'
  pdf: 'https://arxiv.org/pdf/1811.01533v1#page=2'
---

In computer vision, transfer learning has been standard practice for over a decade: pre-train a convolutional backbone on ImageNet, replace the final classification head, and fine-tune on your target task. Even when the target domain looks quite different—medical scans, satellite tiles, or defect inspection—low-level edge and texture filters transfer remarkably well.

When we looked at **time series classification (TSC)** in 2018, almost no one had systematically tested whether the same recipe worked for 1D temporal data. There was no universal "ImageNet of time series." Datasets in the UCR archive ranged from heartbeats and whale calls to power demand and insect wingbeats, with wildly different lengths, sampling rates, and physical meanings.

In our IEEE BigData 2018 paper, _Transfer learning for time series classification_, we ran an exhaustive empirical study to find out whether deep transfer learning actually works on time series—and how to know _which_ source dataset to transfer from.

## Exhaustive Transfer Across 85 Datasets (7,140 Models)

To avoid drawing conclusions from a handful of cherry-picked pairs, we tested every possible directed transfer across the **85 datasets** of the UCR archive:

1. **Backbone:** We used a **Fully Convolutional Network (FCN)**—one of the strongest end-to-end architectures for time series—consisting of three convolutional blocks followed by Global Average Pooling and a softmax layer.
2. **Pre-training:** We trained one FCN from scratch on each of the 85 datasets.
3. **Fine-tuning:** For each target dataset, we loaded the convolutional weights from each of the other **84 source datasets**, initialized a fresh output softmax layer matching the target's classes, and fine-tuned the whole network end-to-end.

Because FCN uses Global Average Pooling rather than a flattened dense layer, its convolutional weights transfer cleanly even when the source and target time series have **different lengths**. In total, this matrix of experiments produced **85 × 84 = 7,140 fine-tuned deep neural networks**.

When the source dataset is well matched—such as pre-training on `ElectricDevices` and fine-tuning on `OSULeaf`—transfer learning shrinks the generalization gap dramatically right from the earliest epochs.

<figure class="article-figure">
  <div class="article-figure-frame">
    <img src="/figures/transfer-loss.svg" width="250" height="201" alt="Training and test loss curves on OSULeaf with and without transfer learning from ElectricDevices, showing much lower test loss with transfer learning." />
  </div>
  <figcaption>
    <a href="https://arxiv.org/pdf/1811.01533v1#page=1">Fig. 1 · Train and test loss on OSULeaf with vs. without transfer learning from ElectricDevices ↗</a>
  </figcaption>
</figure>

## The Surprising Reality: Positive and Negative Transfer

Aggregating the best, median, and worst source transfers for every target dataset across all 85 UCR benchmarks dismantled any naive assumption that "pre-training always helps":

- **Positive transfer is real and substantial:** for almost every target dataset (blue dots above the diagonal), there existed a source dataset whose pre-trained weights beat training from scratch—sometimes dramatically when target data was scarce.
- **Naive transfer causes severe negative transfer:** picking an incompatible source dataset (red dots below the diagonal) often degraded accuracy drastically—in extreme cases like `OliveOil`, dropping accuracy from 93.3% down to 16.7%.

<figure class="article-figure">
  <div class="article-figure-frame">
    <img src="/figures/transfer-aggregated.svg" width="249" height="204" alt="Scatter plot of minimum, median, and maximum fine-tuned accuracies with vs. without transfer learning across 85 UCR datasets, showing strong gains with good sources and steep drops with poor sources." />
  </div>
  <figcaption>
    <a href="https://arxiv.org/pdf/1811.01533v1#page=7">Fig. 5 · Minimum, median, and maximum fine-tuned accuracy vs. training from scratch across all 85 UCR datasets ↗</a>
  </figcaption>
</figure>

In other words, the bottleneck wasn't whether convolutional features could transfer across time series—they clearly could. The real challenge was **source dataset selection**: given a new target dataset, how do you choose the right pre-trained model _before_ spending GPU hours trying all 84 candidates?

## Predicting the Best Source with DTW and DBA

Directly comparing every time series in a source dataset against every series in a target dataset is computationally expensive and noisy. Instead, we needed a compact, shape-aware representation of each dataset.

Our solution combined two classic tools from time series data mining:

1. **Summarize each class with DBA (DTW Barycenter Averaging):** For every class in every dataset's training split, we computed a single prototype time series using **DBA**, which aligns series elastically in time rather than averaging misaligned peaks point-by-point.
2. **Measure inter-dataset distance with DTW (Dynamic Time Warping):** To estimate how structurally compatible a candidate source dataset is with a target dataset, we took the **minimum DTW distance** between their class prototypes. Because DTW tolerates local shifts and stretching along the time axis, it captures shared waveform geometry even when datasets differ in phase or length.

Given a target dataset, the method selects the source dataset with the **smallest DTW distance** and fine-tunes from its pre-trained FCN weights.

## Results: 71 Wins Out of 85 Datasets

Comparing DTW-guided source selection against random source selection across all 85 UCR datasets showed a decisive advantage:

- Our DTW + DBA similarity selector achieved **71 wins, 0 ties, and 14 losses** against choosing a random source (`p < 10⁻⁷`, Wilcoxon signed-rank test).
- It consistently avoided the worst negative-transfer cliffs that occur when blindly transferring across unrelated signal families.
- Equally interesting, the best source dataset wasn't always from the same human-assigned domain label—for example, `RefrigerationDevices` boosted `ShapeletSim` from 76% to 93% because both shared sharp spiky subsequences, which DTW uncovered automatically.

<figure class="article-figure">
  <div class="article-figure-frame">
    <img src="/figures/transfer-dtw-results.svg" width="249" height="204" alt="Pairwise accuracy scatter plot comparing DTW-guided source selection against random source selection across 85 UCR datasets, achieving 71 wins, 0 ties, and 14 losses with p-value under 10^-7." />
  </div>
  <figcaption>
    <a href="https://arxiv.org/pdf/1811.01533v1#page=8">Fig. 6 · DTW-guided source selection vs. random source selection across 85 datasets (71 wins, 0 ties, 14 losses; p &lt; 10⁻⁷) ↗</a>
  </figcaption>
</figure>

## Lessons for Modern Time Series Transfer and Foundation Models

Today, the time series community is actively building large pre-trained foundation models and studying unsupervised domain adaptation (including our later [UDA-4-TSC benchmark](https://github.com/EricssonResearch/UDA-4-TSC)). Looking back, the core findings from those 7,140 models still apply directly:

- **Signal geometry matters more than domain labels.** Transferability depends on shared local shapes, frequency content, and temporal dynamics, not just whether two datasets come from the same industry.
- **Always check for negative transfer against a from-scratch baseline.** Pre-training is an inductive bias, not a guaranteed free lunch—especially when target signals exhibit domain shifts or distinct sampling regimes.
- **Lightweight similarity heuristics pay off.** Even a fast prototype-level distance check before fine-tuning can save enormous compute and protect downstream accuracy.

You can explore the full experimental analysis in the [paper PDF](https://arxiv.org/pdf/1811.01533.pdf) or inspect the code and transfer matrices in the [bigdata18 repository](https://github.com/hfawaz/bigdata18).

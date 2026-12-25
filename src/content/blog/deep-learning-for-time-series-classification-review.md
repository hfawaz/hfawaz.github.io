---
title: 'Deep Learning for Time Series Classification: Lessons from 8,730 Models'
summary: 'Why we benchmarked nine deep neural network architectures across 97 time series datasets, why ResNet and FCN stood out, and what the results still teach practitioners today.'
publishedAt: '2026-12-25'
paperId: 'ismailfawaz2018deep'
tags:
  - Time Series
  - Deep Learning
  - Benchmarks
figure:
  src: '/figures/discriminative-conv.svg'
  width: 242
  height: 192
  alt: 'A learned 1D convolutional filter sliding across two GunPoint time series classes, producing distinct activations over the discriminative region.'
  caption: 'Fig. 2 · A learned discriminative 1D convolution separating two classes on GunPoint'
  pdf: 'https://arxiv.org/pdf/1809.04356v4#page=7'
---

When I started my PhD in 2017, deep learning had already transformed computer vision and was rapidly reshaping natural language processing. Yet in **time series classification (TSC)**, the picture was much murkier. Papers were proposing new neural architectures every few months, but each one used different datasets, preprocessing pipelines, training budgets, and evaluation splits. If you were a researcher or engineer trying to decide whether a deep network could compete with classical baselines like 1-NN Dynamic Time Warping (DTW) or COTE, there was no clean empirical answer.

That gap motivated our 2019 _Data Mining and Knowledge Discovery_ review, _Deep learning for time series classification: a review_, along with the open-source [dl-4-tsc](https://github.com/hfawaz/dl-4-tsc/) repository. Our goal was simple: put the field's leading deep learning architectures on a level playing field, measure them rigorously, and release every trained model and script so anyone could reproduce or extend the work.

## Structuring the Landscape

Before running a single experiment, we needed a clear taxonomy. Across the literature, deep learning approaches for time series classification fell into two broad families:

- **Generative approaches**, which first learn an unsupervised representation of the time series (for example with autoencoders or echo state networks) before fitting a classifier on top.
- **Discriminative approaches**, which learn the mapping from raw time series—or engineered transformations such as recurrence plots and Gramian angular fields—directly to class probabilities end-to-end.

<figure class="article-figure">
  <div class="article-figure-frame">
    <img src="/figures/tsc-taxonomy.svg" width="476" height="278" alt="Taxonomy tree splitting Deep Learning for TSC into Generative Models (Auto Encoders, Echo State Networks) and Discriminative Models (Feature Engineering, End-to-End)." />
  </div>
  <figcaption>
    <a href="https://arxiv.org/pdf/1809.04356v4#page=11">Fig. 5 · Taxonomy of deep learning approaches for time series classification ↗</a>
  </figcaption>
</figure>

End-to-end discriminative models were particularly compelling because they removed the brittle manual feature-engineering step that dominated traditional TSC pipelines. The open question was which inductive biases actually worked best on 1D temporal signals.

## The Experimental Setup

To answer that question without cherry-picking, we implemented **nine deep learning architectures** inside a single unified framework and evaluated them across **97 datasets**:

- **85 univariate datasets** from the UCR Time Series Classification Archive, spanning ECG readings, spectrographs, motion sensors, audio outlines, and industrial telemetry.
- **12 multivariate datasets** covering multi-channel domains such as human activity recognition, character trajectories, and sensor arrays.

Because neural network training is stochastic, running each model once per dataset would have mixed genuine architectural differences with random initialization noise. We trained 10 runs across every dataset–architecture pair, producing **8,730 trained deep learning models** in total.

The nine architectures spanned the full design spectrum of the time:

1. **MLP** — a simple multi-layer perceptron baseline with dropout.
2. **FCN** — a three-block Fully Convolutional Network with batch normalization and Global Average Pooling (GAP).
3. **ResNet** — a deeper convolutional network adding residual skip connections across three convolutional blocks.
4. **Encoder** — a hybrid convolutional network incorporating an attention-style mechanism before classification.
5. **MCNN** — Multi-Scale Convolutional Neural Network with heavy downsampling and moving-average transformations.
6. **t-LeNet** — an adaptation of LeNet to 1D series paired with window slicing and warping.
7. **MCDCNN** — Multi-Channel Deep CNN applying convolutions independently per channel on multivariate inputs.
8. **Time-CNN** — a traditional CNN using local pooling and mean squared error loss.
9. **TWIESN** — Time-Warping Invariant Echo State Network, representing reservoir computing.

## What Won—and Why

When we aggregated pairwise wins, losses, and statistical significance using critical difference diagrams, a clear hierarchy emerged: **ResNet** ranked first overall (winning on 50 of 85 UCR datasets), closely followed by **FCN**, with **Encoder** in third place.

<figure class="article-figure">
  <div class="article-figure-frame">
    <img src="/figures/classifier-comparison.svg" width="382" height="83" alt="Critical difference diagram comparing nine deep learning classifiers on the UCR/UEA time series archive, with ResNet and FCN ranked highest." />
  </div>
  <figcaption>
    <a href="https://arxiv.org/pdf/1809.04356v4#page=22">Fig. 7 · Critical difference diagram comparing all nine deep classifiers on the UCR/UEA archive ↗</a>
  </figcaption>
</figure>

More important than the leaderboard itself were the architectural principles separating the top models from the rest:

### 1. Avoid Aggressive Local Pooling

Architectures like t-LeNet and MCNN inherited max-pooling habits straight from 2D image classification. On short or phase-sensitive time series, repeated strided pooling discards fine temporal alignment too early. Both FCN and ResNet preserve the full temporal resolution throughout their convolutional blocks, keeping stride 1 and zero-padding so every layer can inspect exact local shapes.

### 2. Replace Flattening with Global Average Pooling

Traditional CNNs flatten the final feature maps into a large dense layer, which explodes parameter count and makes small UCR datasets overfit immediately. By replacing flattening with **Global Average Pooling (GAP)** right before the softmax layer, FCN and ResNet drastically cut parameter count and gain translation invariance along the time axis.

### 3. Residual Connections Unlock Depth

ResNet's skip connections let gradients flow cleanly across its nine convolutional layers without degradation. On larger and more complex datasets, that extra capacity translated directly into higher accuracy than FCN while remaining stable to train.

### 4. End-to-End Beats Fragile Hyperparameter Pipelines

Several competing architectures required dataset-specific preprocessing, heavy window slicing, or manual tuning to behave well. ResNet and FCN delivered strong accuracy out of the box with a single consistent configuration across dozens of wildly different domains.

## Inside the Learned Representations

One recurring objection to deep learning in scientific and medical domains—such as our parallel work on surgical skill assessment—is interpretability. Because FCN and ResNet use **Global Average Pooling**, they unlock two complementary ways to inspect what the network has actually learned:

- **Class Activation Maps (CAM):** projecting softmax weights back onto the final convolutional feature maps highlights the exact time steps that drove the predicted class.
- **Multi-Dimensional Scaling (MDS) of GAP features:** projecting the raw input series alongside the learned GAP vectors shows how convolutional layers untangle non-linearly separable temporal classes into cleanly separated clusters.

<figure class="article-figure article-figure-tall">
  <div class="article-figure-frame">
    <img src="/figures/gunpoint-mds.svg" width="475" height="421" alt="Three Multi-Dimensional Scaling plots on GunPoint: raw input series are tangled together, while the Global Average Pooling latent features from FCN and ResNet become cleanly linearly separable." />
  </div>
  <figcaption>
    <a href="https://arxiv.org/pdf/1809.04356v4#page=35">Fig. 15 · MDS projection on GunPoint: raw time series (top) vs. linearly separable GAP representations learned by FCN and ResNet (bottom) ↗</a>
  </figcaption>
</figure>

## Practical Takeaways That Still Hold

Time series modeling has evolved significantly since 2019—InceptionTime, ROCKET variants, and foundation models have pushed accuracy and speed much further. Even so, the core lessons from those 8,730 runs remain surprisingly durable:

- **Start with strong, simple convolutional baselines.** Before reaching for a complex transformer on a labeled classification task, benchmark an FCN, ResNet, or InceptionTime model first.
- **Benchmark broadly and report variance.** Single-dataset wins rarely generalize across the diversity of real-world time series.
- **Release reproducible code.** A large share of the paper's impact came from `dl-4-tsc` giving researchers and engineers a clean baseline they could run on day one.

If you want to dive into the full tables, architecture diagrams, and statistical tests, read the [paper PDF](https://arxiv.org/pdf/1809.04356.pdf) or explore the [dl-4-tsc codebase](https://github.com/hfawaz/dl-4-tsc/).

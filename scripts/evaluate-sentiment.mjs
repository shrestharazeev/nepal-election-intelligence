// Evaluate the lexicon sentiment predictions against the hand-labeled set.
// Reads site/data/sentiment-eval.json, writes site/data/sentiment-eval-results.json.
// Usage: node site/scripts/evaluate-sentiment.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const evalPath = join(here, "..", "data", "sentiment-eval.json");
const outPath = join(here, "..", "data", "sentiment-eval-results.json");

const LABELS = ["positive", "negative", "neutral"];
const data = JSON.parse(readFileSync(evalPath, "utf8"));
const items = data.items.filter(
  (i) => LABELS.includes(i.predicted) && LABELS.includes(i.hand_label)
);

function metrics(rows) {
  const confusion = {};
  for (const actual of LABELS) {
    confusion[actual] = {};
    for (const predicted of LABELS) confusion[actual][predicted] = 0;
  }
  let correct = 0;
  for (const i of rows) {
    confusion[i.hand_label][i.predicted] += 1;
    if (i.hand_label === i.predicted) correct += 1;
  }
  const perClass = {};
  for (const label of LABELS) {
    const tp = confusion[label][label];
    const predictedCount = LABELS.reduce((s, a) => s + confusion[a][label], 0);
    const actualCount = LABELS.reduce((s, p) => s + confusion[label][p], 0);
    const precision = predictedCount ? tp / predictedCount : 0;
    const recall = actualCount ? tp / actualCount : 0;
    const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
    perClass[label] = {
      precision: +precision.toFixed(4),
      recall: +recall.toFixed(4),
      f1: +f1.toFixed(4),
      support_hand_labeled: actualCount,
      predicted_count: predictedCount,
      true_positives: tp,
    };
  }
  const macroF1 = LABELS.reduce((s, l) => s + perClass[l].f1, 0) / LABELS.length;
  return {
    n: rows.length,
    accuracy: rows.length ? +(correct / rows.length).toFixed(4) : 0,
    macro_f1: +macroF1.toFixed(4),
    per_class: perClass,
    confusion_matrix_rows_hand_label_cols_predicted: confusion,
  };
}

const overall = metrics(items);
const byLayer = {};
for (const layer of [...new Set(items.map((i) => i.layer))]) {
  byLayer[layer] = metrics(items.filter((i) => i.layer === layer));
}

const results = {
  n: overall.n,
  accuracy: overall.accuracy,
  macro_f1: overall.macro_f1,
  per_class: overall.per_class,
  confusion: overall.confusion_matrix_rows_hand_label_cols_predicted,
  by_layer: byLayer,
  ambiguous_count: items.filter((i) => i.ambiguous).length,
  method: data.sampling_method,
  label_definition: data.label_definition,
  labeled_at: data.labeled_at,
  evaluated_at: new Date().toISOString(),
  note:
    "EXPERIMENTAL: single-annotator hand labels (no inter-annotator agreement); " +
    "DB supplement is mostly English news/discovery headlines stratified by predicted " +
    "label, so overall accuracy is not a population estimate for the people layer. " +
    "Sentiment describes tone of collected public content only — not voter intention.",
};

writeFileSync(outPath, JSON.stringify(results, null, 2) + "\n");
console.log(`n=${results.n} accuracy=${results.accuracy} macro_f1=${results.macro_f1}`);
for (const label of LABELS) {
  const c = results.per_class[label];
  console.log(
    `${label}: precision=${c.precision} recall=${c.recall} f1=${c.f1} ` +
      `(support=${c.support_hand_labeled}, predicted=${c.predicted_count})`
  );
}
console.log("confusion (rows=hand label, cols=predicted):", JSON.stringify(results.confusion));
for (const [layer, m] of Object.entries(byLayer)) {
  console.log(`${layer}: n=${m.n} accuracy=${m.accuracy} macro_f1=${m.macro_f1}`);
}
console.log(`wrote ${outPath}`);

// Shared by desktop, web, Toy, mini tool and Canvas exports.
const responseLabels = {
  single: "单选", multiple: "多选", boolean: "判断", fill: "填空",
  short: "简答", solution: "解答", calculation: "计算", proof: "证明",
  essay: "写作", analysis: "材料分析", translation: "翻译", drawing: "作图", open: "开放题",
};
function questionType(q) {
  if (q.type) return responseLabels[q.type];
  if (q.answer.length > 1) return "多选";
  const pair = (q.options || []).map((s) => s.trim().toLowerCase()).sort().join("|");
  return ["正确|错误", "对|错", "否|是", "×|√", "false|true"].includes(pair) ? "判断" : "单选";
}
function manual(q) {
  return !q.options?.length && q.type !== "fill";
}
function blankRows(q) {
  return q.blanks || [[q.answer]];
}
function inputValues(q, value) {
  if (q.type !== "fill" || blankRows(q).length === 1) return [value || ""];
  return value ? JSON.parse(value) : blankRows(q).map(() => "");
}
function writtenValue(inputs) {
  const values = Array.from(inputs, (el) => el.value);
  if (!values.some((v) => v.trim())) return "";
  return values.length === 1 ? values[0] : JSON.stringify(values);
}
function matchesAnswer(q, value) {
  if (!value || manual(q)) return false;
  if (q.type !== "fill") return q.answer === value;
  const parts = inputValues(q, value);
  // Fold fullwidth ASCII without collapsing exponents like x² to x2.
  const norm = (v) => v.trim().replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  return blankRows(q).every((row, k) => row.some((v) => norm(v) === norm(parts[k])));
}
function tagsFor(q) {
  if (q.tags?.length) return q.tags.map((t) => typeof t === "string" ? {name: t} : t);
  return q.topic ? [{id: q.topicId, name: q.topic, type: q.topicType}] : [];
}

// 判断题型的对错：单选看 correctIndex，多选（诊断题）看集合是否完全一致。
export function isMultiChoice(item) {
  return Array.isArray(item?.correctIndexes) && item.correctIndexes.length > 0;
}

export function isOrderQuestion(item) {
  return Array.isArray(item?.correctOrder) && item.correctOrder.length > 0;
}

export function isAnswerCorrect(item, indexes) {
  const selected = Array.isArray(indexes) ? indexes : [];
  if (!selected.length) return false;
  if (isOrderQuestion(item)) {
    if (selected.length !== item.correctOrder.length) return false;
    return selected.every((value, position) => value === item.correctOrder[position]);
  }
  if (isMultiChoice(item)) {
    const expected = [...new Set(item.correctIndexes)].sort((a, b) => a - b).join(',');
    const actual = [...new Set(selected)].sort((a, b) => a - b).join(',');
    return expected === actual;
  }
  return Number.isInteger(item?.correctIndex) && selected[0] === item.correctIndex;
}

// 多选的答案存成位掩码：4 个选项最大 15，塞得进 selected_index 整数列
export function encodeSelection(indexes) {
  return (indexes || []).reduce((mask, index) => mask | (1 << index), 0);
}

// 排序题按顺序拼成十进制数字：2,0,1,3 → 2013，同样塞进整数列
export function encodeOrder(indexes) {
  return Number((indexes || []).join('')) || 0;
}

export function decodeSelection(mask) {
  const out = [];
  for (let index = 0; index < 8; index += 1) {
    if (mask & (1 << index)) out.push(index);
  }
  return out;
}

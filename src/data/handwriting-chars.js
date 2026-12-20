// Character pools for the handwriting module. Each mode picks N random
// non-repeating entries from its pool to use as demo rows.

export const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

export const LETTERS = [
  'A','B','C','D','E','F','G','H','I','J','K','L','M',
  'N','O','P','Q','R','S','T','U','V','W','X','Y','Z',
];

export const LOWER_LETTERS = [
  'a','b','c','d','e','f','g','h','i','j','k','l','m',
  'n','o','p','q','r','s','t','u','v','w','x','y','z',
];

// Simple-stroke Chinese characters suitable for early handwriting practice.
export const CHINESE = [
  '白','中','甲','大','日','月','人','上','下','口',
  '田','目','水','火','山','土','木','工','正','九',
  '小','牛','公','之','一','二','三','八','十','王',
];

// Standard stroke counts, so a half-written character cannot pass early
// (see glyph-match.js judgeInk).
export const CHINESE_STROKES = {
  白: 5, 中: 4, 甲: 5, 大: 3, 日: 4, 月: 4, 人: 2, 上: 3, 下: 3, 口: 3,
  田: 5, 目: 5, 水: 4, 火: 4, 山: 3, 土: 3, 木: 4, 工: 3, 正: 5, 九: 2,
  小: 3, 牛: 4, 公: 4, 之: 3, 一: 1, 二: 2, 三: 3, 八: 2, 十: 2, 王: 4,
};

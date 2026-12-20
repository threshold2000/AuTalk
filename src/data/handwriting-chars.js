// Character pools for the handwriting module. Each mode picks N random
// non-repeating entries from its pool to use as demo rows.

export const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

export const LETTERS = [
  'A','B','C','D','E','F','G','H','I','J','K','L','M',
  'N','O','P','Q','R','S','T','U','V','W','X','Y','Z',
];

// Simple-stroke Chinese characters suitable for early handwriting practice.
export const CHINESE = [
  '白','中','甲','大','日','月','人','上','下','口',
  '田','目','水','火','山','土','木','工','正','九',
  '小','牛','公','之','一','二','三','八','十','王',
];

// Keep an incomplete response distinct from a genuine score of zero.
export function susScore(answers) {
  if (!Array.isArray(answers) || answers.length !== 10) return null;
  let total = 0;
  for (const [index, answer] of answers.entries()) {
    if (!Number.isInteger(answer) || answer < 1 || answer > 5) return null;
    total += index % 2 === 0 ? answer - 1 : 5 - answer;
  }
  return total * 2.5;
}

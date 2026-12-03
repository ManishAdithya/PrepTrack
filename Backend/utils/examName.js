// "Control Systems Mid-term", or just the subject when the type is "Other" (it reads oddly in a sentence)
export const examName = (e) => (e.type && e.type !== "Other" ? `${e.subject} ${e.type}` : e.subject);

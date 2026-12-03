// WhatsApp-style forum reactions (the same list as Backend/models/Discussion.js)
export const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

// Apply a reaction locally the same way the server does, so the tap feels instant
export function applyReaction(list = [], userId, name, emoji) {
  const mine = list.find((r) => String(r.userId) === String(userId));
  if (mine && mine.emoji === emoji) return list.filter((r) => r !== mine);
  if (mine) return list.map((r) => (r === mine ? { ...r, emoji } : r));
  return [...list, { userId, name, emoji, at: new Date().toISOString() }];
}

// The full panel behind the "+" button, by group (any single emoji is accepted by the server)
export const EMOJI_GROUPS = [
  {
    name: "Smileys",
    emojis: ["😀", "😃", "😄", "😁", "😆", "😅", "🤣", "😂", "🙂", "😉", "😊", "😇", "🥰", "😍", "🤩", "😘", "😋", "😛", "😜", "🤪", "🤗", "🤭", "🤫", "🤔", "🤐", "🤨", "😐", "😑", "😶", "😏", "😒", "🙄", "😬", "😌", "😔", "😪", "🤤", "😴", "😷", "🤒", "🤕", "🤯", "🥳", "😎", "🤓", "🧐", "😕", "😟", "🙁", "😮", "😯", "😲", "😳", "🥺", "😦", "😧", "😨", "😰", "😥", "😢", "😭", "😱", "😖", "😣", "😞", "😓", "😩", "😫", "🥱", "😤", "😡", "😠", "🤬", "💀", "🤡", "👻", "🤖"],
  },
  {
    name: "Gestures",
    emojis: ["👍", "👎", "👏", "🙌", "👐", "🤝", "🙏", "✌️", "🤞", "🤟", "🤘", "👌", "🤌", "👈", "👉", "👆", "👇", "☝️", "✋", "👋", "🤙", "💪", "🫡", "🫶", "👀", "🧠"],
  },
  {
    name: "Hearts",
    emojis: ["❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "🤎", "💔", "❤️‍🔥", "💕", "💖", "💯", "💢", "💥", "💫", "💤"],
  },
  {
    name: "Study",
    emojis: ["📚", "📖", "📝", "✏️", "📌", "📎", "📅", "⏰", "⌛", "💡", "🔋", "⚡", "🧮", "📐", "📏", "🔬", "💻", "🖥️", "📱", "🎓", "🏆", "🥇", "🎯", "✅", "❌", "❓", "❗", "⚠️"],
  },
  {
    name: "Fun",
    emojis: ["🔥", "✨", "🎉", "🎊", "🚀", "⭐", "🌟", "☕", "🍕", "🍫", "🎵", "🎮", "⚽", "🏏", "😺", "🐐", "🦁", "🐼", "🌈", "☀️", "🌙", "🙈"],
  },
];

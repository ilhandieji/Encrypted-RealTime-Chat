const QUESTION_REPLIES = [
  "Good question, let me check and get back to you",
  "I think so, yes",
  "Not sure yet, can we talk about it tomorrow?",
  "Yes! Sounds good",
  "Hmm, probably not this week",
]

const GENERAL_REPLIES = [
  "Sounds good 👍",
  "Haha, true",
  "Nice!",
  "On it",
  "Thanks for the heads up",
  "Makes sense",
  "Let's do it",
  "I'll take a look later today",
  "Agreed",
  "Love it",
  "Can you send me the link?",
  "Just saw this, give me a minute",
]

const GREETING_REPLIES = ["Hey! How's it going?", "Hi 👋", "Hey, what's up?"]

const GREETING = /^(hi|hey|hello|yo|hiya)\b/i

/** Picks a plausible reply for the mock backend. */
export function pickReply(body: string) {
  const pool = GREETING.test(body.trim())
    ? GREETING_REPLIES
    : body.trim().endsWith("?")
      ? QUESTION_REPLIES
      : GENERAL_REPLIES
  return pool[Math.floor(Math.random() * pool.length)] ?? "👍"
}

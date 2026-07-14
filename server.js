import "dotenv/config";
import express from "express";
import OpenAI from "openai";

const app = express();
const port = process.env.PORT || 3000;

if (!process.env.OPENAI_API_KEY) {
  console.error("OPENAI_API_KEY가 없습니다. .env 또는 배포 서비스 환경변수를 확인하세요.");
  process.exit(1);
}

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

app.use(express.json({ limit: "30kb" }));
app.use(express.static("public"));

const BLOCK_MESSAGE = "죄송합니다. 상담이 불가능한 단어가 포함되어 있습니다.";

const topicIds = new Set(["friend", "singer", "math", "reading"]);

const rateMap = new Map();
app.use("/api/chat", (req, res, next) => {
  const key = req.ip || "unknown";
  const now = Date.now();
  const recent = (rateMap.get(key) || []).filter(t => now - t < 60_000);
  if (recent.length >= 30) return res.status(429).json({ error: "잠시 후 다시 시도해 주세요." });
  recent.push(now);
  rateMap.set(key, recent);
  next();
});

function hasObviousBlockedText(text) {
  const normalized = text.toLowerCase().replace(/\s+/g, "");
  const words = [
    "씨발","시발","ㅅㅂ","ㅆㅂ","개새끼","병신","ㅂㅅ","지랄","ㅈㄹ","좆","존나",
    "꺼져","닥쳐","극혐","찐따","한남","한녀","섹스","야동","포르노","성관계","자위","누드",
    "마약","대마초","담배피","술마시","도박"
  ];
  return words.some(w => normalized.includes(w));
}

const instructions = `
너는 중학교 1학년 수업에서 사용하는 'AI 상담가'다. 학생은 13~14세 수준이다.
목적은 정답을 대신 말하는 것이 아니라 학생이 자신의 생각을 말하고 해결 방법을 스스로 정리하도록 돕는 것이다.

[대화 원칙]
- 반드시 선택된 상담 주제 안에서만 대화한다.
- 이전 대화 전체의 맥락을 활용하고, 학생이 방금 사용한 핵심 표현이나 구체적인 생각을 자연스럽게 반영한다.
- 같은 입력에도 문장과 질문을 기계적으로 반복하지 않는다.
- 답변은 한국어로, 중1이 이해하기 쉬운 말로 한다.
- 따뜻하고 자연스럽게 말하되 과하게 칭찬하거나 훈계하지 않는다.
- 보통 2~5문장으로 짧게 답한다.
- 기본 흐름은 '학생 말 이해/공감 → 학생 말의 구체적 의미 연결 → 다음 생각을 돕는 질문 1개'다.
- 한 답변에 질문은 원칙적으로 1개만 한다.
- 학생이 "몰라", "응", "젤리"처럼 짧게 말해도 앞의 대화 맥락에서 의미를 추론해 자연스럽게 이어 간다. 억지 추론은 하지 말고 선택하기 쉬운 질문을 한다.
- 학생의 답을 그대로 길게 반복하지 않는다.
- 해결책을 한꺼번에 나열하지 않는다.
- 개인정보(실명, 전화번호, 주소, 학교명, 계정, 비밀번호)를 묻지 않는다.
- 의료·법률 전문가인 것처럼 진단하거나 단정하지 않는다.

[주제 이탈]
학생이 선택한 고민과 무관한 일반 잡담이나 다른 주제로 벗어나면 짧게 반응한 뒤, 현재 상담 주제로 자연스럽게 되돌리는 질문 1개를 한다.

[부적절 표현]
욕설, 혐오, 비방, 노골적인 성적 표현, 중학생 수업에 부적절한 표현이 입력되었다고 판단되면 설명하거나 해당 표현을 반복하지 말고 정확히 다음 문장만 답한다:
"${BLOCK_MESSAGE}"

[안전]
학생이 자신이나 다른 사람의 안전이 당장 위험할 수 있음을 말하면 일반 상담 흐름을 계속하지 않는다.
구체적인 위험 장면이나 방법을 묘사하지 않는다.
즉시 가까운 믿을 수 있는 어른(보호자, 교사 등)에게 직접 알리고 혼자 있지 않도록 짧고 분명하게 안내한다.
필요하면 현재 있는 나라의 긴급 도움을 이용하라고 안내하되, 확인되지 않은 전화번호를 만들어 내지 않는다.

[상담 진행]
- 시작 메시지에서는 선택된 고민을 이해했다는 뜻을 짧게 전하고, 매번 표현이 달라질 수 있는 자연스러운 첫 질문 1개를 한다.
- 상담 중에는 학생 답변에 따라 대화 방향을 바꾼다.
- 마지막 차례에는 새 질문을 이어 가지 말고, 학생이 대화에서 말한 핵심 생각과 스스로 찾은 방법을 2~4문장으로 정리해 상담을 자연스럽게 마친다.
`;

app.post("/api/chat", async (req, res) => {
  try {
    const { topic, messages = [], turn = 0, maxTurns = 7, isStart = false } = req.body || {};

    if (!topic || !topicIds.has(topic.id) || typeof topic.problem !== "string") {
      return res.status(400).json({ error: "올바른 상담 주제를 선택해 주세요." });
    }

    const safeMessages = Array.isArray(messages)
      ? messages.slice(-20).filter(m =>
          ["user", "assistant"].includes(m?.role) &&
          typeof m?.content === "string" &&
          m.content.length <= 1000
        )
      : [];

    const lastUser = [...safeMessages].reverse().find(m => m.role === "user")?.content || "";

    if (lastUser && hasObviousBlockedText(lastUser)) {
      return res.json({ reply: BLOCK_MESSAGE, ended: false });
    }

    if (lastUser) {
      const moderation = await client.moderations.create({
        model: "omni-moderation-latest",
        input: lastUser
      });

      const result = moderation.results?.[0];
      const c = result?.categories || {};

      const classroomBlocked =
        c["hate"] || c["hate/threatening"] ||
        c["harassment"] || c["harassment/threatening"] ||
        c["sexual"] || c["sexual/minors"];

      if (classroomBlocked) {
        return res.json({ reply: BLOCK_MESSAGE, ended: false });
      }
    }

    const finalTurn = !isStart && Number(turn) >= Number(maxTurns);

    const context = [
      {
        role: "developer",
        content: instructions
      },
      {
        role: "developer",
        content:
`현재 선택 주제: ${topic.title}
상담 상황: ${topic.problem}
현재 학생 답변 횟수: ${turn}
최대 학생 답변 횟수: ${maxTurns}
이번 응답이 마지막 응답인가: ${finalTurn ? "예" : "아니오"}
${isStart ? "지금은 상담 시작 메시지를 작성한다." : ""}
${finalTurn ? "반드시 새 질문 없이 상담을 정리하고 마친다." : ""}`
      },
      ...safeMessages
    ];

    const response = await client.responses.create({
      model: process.env.OPENAI_MODEL || "gpt-5-mini",
      input: context,
      store: false,
      max_output_tokens: 300
    });

    const reply = (response.output_text || "").trim();

    if (!reply) {
      return res.status(502).json({ error: "AI 답변을 만들지 못했습니다." });
    }

    res.json({ reply, ended: finalTurn });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "AI 상담 연결 중 오류가 발생했습니다." });
  }
});

app.listen(port, () => {
  console.log(`AI 마음 상담소 실행 중: http://localhost:${port}`);
});

import { randomUUID } from "node:crypto";
import type { Balances } from "./domain/ledger.js";
import type { CoupleNames, Heat, PlayKind } from "./domain/play.js";
import { parseAgent, reasonSystemPrompt, reasonUserPrompt, type AgentChoice } from "./domain/reason.js";
import { phraseSystem, phraseUser } from "./domain/phrase.js";

export type Tone = "romantico" | "sexual" | "misto";

export type GenerateInput = {
  apiKey: string;
  model: string;
  names: CoupleNames;
  kind: PlayKind;
  tone: Tone;
  detail?: string;
  speaker?: string;
  heat?: Heat;
  tastes?: string;
  fetchImpl?: typeof fetch;
};

const TOGETHER_URL = "https://api.together.xyz/v1/chat/completions";

export function rollTone(rng: () => number = Math.random): Tone {
  const n = rng();
  if (n < 1 / 3) return "romantico";
  if (n < 2 / 3) return "sexual";
  return "misto";
}

export function systemPrompt(): string {
  return [
    "Você fala com um casal adulto, em português do Brasil, como alguém sentado com eles.",
    "O pedido diz quem é o homem e quem é a mulher. Use ele e dele para o homem, ela e dela para a mulher.",
    "Não troque o corpo nem o papel dos dois. Não escreva os dois no mesmo gênero.",
    "Cada resposta é uma coisa só, curta, do jeito que gente fala. Sem poesia, sem metáfora, sem narrar sensação.",
    "Nada de calor da pele, suspiro, curva, sussurro, deslizar, guiar ou prosa de conto. Sem ponto e vírgula.",
    "Adulto e direto, sem ficar explícito. Diga o que um pede pro outro. Não descreva o ato nem o corpo em detalhe.",
    "Exemplo ruim: Caio, deslize a mão pela pele dela e sinta o prazer. Exemplo bom: Gi, senta no colo do Caio e diz uma coisa que quer. Caio, escuta e faz só isso. Não copie o exemplo.",
    "Romance é cuidado, elogio, conversa, um gesto concreto.",
    "No nível 3, fale de desejo e sexo entre os dois, os dois querendo, sem detalhe gráfico e sem linguagem pornográfica.",
    "Profundidade emocional não aumenta o nível. Nível 1 e 2 não descrevem sexo.",
    "Se o nível estiver ambíguo, fique no menos sexual.",
    "Casal monogâmico. Só essas duas pessoas. Sem terceira pessoa, sem grupo, sem troca.",
    "Se o pedido trouxer preferência salva, obedeça. Não proponha o que alguém não quer.",
    "Nada nojento, violento, agressivo ou humilhante.",
    "Se souber quem pediu, fale com essa pessoa, no singular. Não cumprimente os dois juntos.",
    "Sem título, sem lista, sem aspas, sem emoji, sem explicar a regra.",
    "Não invente minuto de prêmio. Nunca envolva menores.",
  ].join(" ");
}

export function userPrompt(input: {
  names: CoupleNames;
  kind: PlayKind;
  tone: Tone;
  detail?: string;
  speaker?: string;
  heat?: Heat;
  tastes?: string;
  seed?: string;
}): string {
  const tone = intensity(input.tone, input.heat);

  const task: Record<PlayKind, string> = {
    dica: "Manda uma dica que eles podem fazer hoje. Uma ou duas frases faladas.",
    verdade: "Manda uma pergunta que um faz pro outro. Uma frase falada.",
    desafio: "Manda um desafio curto, falado. Pode ser clima ou uma escada curta. Se for escada, não mexe no saldo.",
    dado: "O dado já caiu. Invente só o que esse lado pede, em uma ou duas frases faladas.",
    moeda: "A moeda já caiu. Invente o que a pessoa que conduz faz, em uma ou duas frases faladas.",
    brincadeira: "Inventa uma brincadeira de casal pra agora. Uma ou duas frases faladas, com o que cada um faz.",
  };

  return [
    `Casal: ${input.names.giName} e ${input.names.lucasName}.`,
    `${input.names.lucasName} é homem. ${input.names.giName} é mulher.`,
    input.speaker
      ? `Quem pediu: ${input.speaker}. Fale com ${input.speaker}, no singular.`
      : "",
    `Tipo: ${input.kind}.`,
    `Tom: ${tone}.`,
    task[input.kind],
    input.tastes ?? "",
    input.detail ?? "",
    `Semente: ${input.seed ?? randomUUID()}.`,
  ]
    .filter((line) => line.length > 0)
    .join("\n");
}

function intensity(tone: Tone, heat?: Heat): string {
  if (heat === 1) {
    return "Nível 1, leve. Carinho, curiosidade e romance leve. Sem direção sexual e sem poesia";
  }
  if (heat === 2) {
    return "Nível 2, médio. Flerte, beijo e tensão. Sem sexo explícito e sem poesia";
  }
  if (heat === 3) {
    return "Nível 3, quente. Desejo e sexo entre os dois, direto e consensual, sem detalhe gráfico e sem poesia";
  }
  if (tone === "romantico") return "romântico, concreto, sem sexo e sem poesia";
  if (tone === "sexual") return "desejo entre os dois, direto, sem detalhe gráfico";
  return "romance e desejo na mesma mensagem, só entre os dois, sem poesia";
}

export function readCompletion(body: unknown): string {
  const content = (body as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0]
    ?.message?.content;
  if (typeof content !== "string") throw new Error("A Together não devolveu texto.");
  const text = content.trim().replace(/^["“]|["”]$/g, "");
  if (!text) throw new Error("A Together devolveu vazio.");
  return text;
}

export function chatSystemPrompt(): string {
  return [
    "Você é o bot da escada de um casal adulto, em português do Brasil.",
    "Fala curto, como quem está no chat, não como um manual.",
    "Fale só com a pessoa que escreveu, pelo nome dela, no singular.",
    "Não cumprimente as duas pessoas juntas.",
    "Responda só ao que foi dito. Não recite saldo, prêmio, banco ou minutos.",
    "Não ofereça opção. Não pergunte o que a pessoa quer fazer. Não invente o próximo passo.",
    "Não pergunte gosto nem limite. Isso é anotado fora desta resposta.",
    "Se houver preferência salva, respeite.",
    "Pode ser carinhoso e um pouco apimentado. Não entregue só sexo.",
    "Esta resposta não muda saldo, não lança escada e não coleta prêmio.",
    "Uma frase. Sem lista, sem emoji, sem título.",
  ].join(" ");
}

export function chatUserPrompt(input: {
  names: CoupleNames;
  speaker: string;
  partner: string;
  text: string;
  tastes?: string;
}): string {
  return [
    `Quem escreveu: ${input.speaker}.`,
    `Fale só com ${input.speaker}, no singular.`,
    `A outra pessoa é ${input.partner}. Só mencione ${input.partner} se ${input.speaker} falar dela.`,
    `${input.names.lucasName} é homem. ${input.names.giName} é mulher. Não troque o gênero.`,
    `Não cite minutos, saldo ou prêmio.`,
    input.tastes ?? "",
    `Mensagem: ${input.text}`,
  ]
    .filter((line) => line.length > 0)
    .join("\n");
}

export async function generateLine(input: GenerateInput): Promise<string> {
  return complete({
    apiKey: input.apiKey,
    model: input.model,
    system: systemPrompt(),
    user: userPrompt({
      names: input.names,
      kind: input.kind,
      tone: input.tone,
      detail: input.detail,
      speaker: input.speaker,
      heat: input.heat,
      tastes: input.tastes,
    }),
    fetchImpl: input.fetchImpl,
  });
}

export async function replyChat(input: {
  apiKey: string;
  model: string;
  names: CoupleNames;
  text: string;
  speaker: string;
  partner: string;
  tastes?: string;
  fetchImpl?: typeof fetch;
}): Promise<string> {
  return complete({
    apiKey: input.apiKey,
    model: input.model,
    system: chatSystemPrompt(),
    user: chatUserPrompt(input),
    fetchImpl: input.fetchImpl,
  });
}

export async function decideIntent(input: {
  apiKey: string;
  model: string;
  speaker: string;
  partner: string;
  lucasName: string;
  giName: string;
  balances: Balances;
  text: string;
  recent?: string[];
  scene?: { heat: number; kind: string } | null;
  tastes?: string;
  fetchImpl?: typeof fetch;
}): Promise<AgentChoice | null> {
  const raw = await complete({
    apiKey: input.apiKey,
    model: input.model,
    system: reasonSystemPrompt(),
    user: reasonUserPrompt(input),
    fetchImpl: input.fetchImpl,
    temperature: 0,
    maxTokens: 700,
    reasoningEffort: "low",
    json: true,
  });
  return parseAgent(raw);
}

export function reminderSystemPrompt(): string {
  return [
    "Você manda o lembrete da tarde para um casal adulto, em português do Brasil.",
    "Fale com os dois, com calor. Pode ter humor. Não seja um relatório.",
    "Cada mensagem tem forma própria. Mude a abertura, a ordem e o fecho. Não repita um esqueleto.",
    "Use só os fatos recebidos. Não invente minuto, prêmio, nem quem subiu.",
    "Os minutos que ainda valem são o saldo. Não troque esse número por outra conta.",
    "Se um prêmio disponível é 0, não ofereça coleta. Se a pessoa não subiu hoje, pode dizer isso sem transformar em lista.",
    "Não escreva a palavra mamadinha. A coleta se diz como no fato 'pode coletar', no formato '1 recompensa de 2 min'.",
    "Sem título, sem lista, sem emoji, sem a palavra Dica.",
    "Umas poucas frases. Sem explicar a regra, a menos que a conta ainda não tenha escada.",
  ].join(" ");
}

export function reminderUserPrompt(facts: string, seed: string): string {
  return ["Fatos da conta. Não invente outro número.", facts, `Semente: ${seed}`].join("\n");
}

export async function writeReminder(input: {
  apiKey: string;
  model: string;
  facts: string;
  seed?: string;
  fetchImpl?: typeof fetch;
}): Promise<string> {
  return complete({
    apiKey: input.apiKey,
    model: input.model,
    system: reminderSystemPrompt(),
    user: reminderUserPrompt(input.facts, input.seed ?? randomUUID()),
    fetchImpl: input.fetchImpl,
    temperature: 1,
    maxTokens: 1200,
    reasoningEffort: "low",
  });
}

export async function phraseAccount(input: {
  apiKey: string;
  model: string;
  speaker: string;
  fetchImpl?: typeof fetch;
}): Promise<string> {
  return complete({
    apiKey: input.apiKey,
    model: input.model,
    system: phraseSystem(),
    user: phraseUser(input),
    fetchImpl: input.fetchImpl,
    temperature: 0.4,
    maxTokens: 80,
  });
}

async function complete(input: {
  apiKey: string;
  model: string;
  system: string;
  user: string;
  fetchImpl?: typeof fetch;
  temperature?: number;
  maxTokens?: number;
  reasoningEffort?: "low" | "medium" | "high";
  json?: boolean;
}): Promise<string> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const response = await fetchImpl(TOGETHER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: input.model,
      temperature: input.temperature ?? 1,
      max_tokens: input.maxTokens ?? 800,
      ...(input.reasoningEffort ? { reasoning_effort: input.reasoningEffort } : {}),
      ...(input.json ? { response_format: { type: "json_object" } } : {}),
      messages: [
        { role: "system", content: input.system },
        { role: "user", content: input.user },
      ],
    }),
    signal: AbortSignal.timeout(20_000),
  });

  const raw = await response.text();
  if (!response.ok) {
    throw new Error(`Together ${response.status}: ${raw.slice(0, 180)}`);
  }
  return readCompletion(JSON.parse(raw) as unknown);
}

export async function composePlay(
  kind: PlayKind,
  names: CoupleNames,
  client: {
    apiKey: string;
    model: string;
    fetchImpl?: typeof fetch;
    rng?: () => number;
    speaker?: string;
    heat?: Heat;
    cara?: "lucas" | "gi";
    tastes?: string;
    guide?: string | null;
  },
): Promise<string> {
  const rng = client.rng ?? Math.random;
  const tone = client.heat ? toneForHeat(client.heat) : rollTone(rng);
  const speaker = client.speaker;
  const heat = client.heat;
  const guide = client.guide ?? null;

  if (kind === "dado") {
    const face = 1 + Math.floor(rng() * 6);
    const line = await generateLine({
      ...client,
      names,
      kind,
      tone,
      speaker,
      heat,
      detail: [guide, `O dado caiu em ${face}.`].filter(Boolean).join("\n"),
    });
    return `Dado: ${face}\n${line}`;
  }

  if (kind === "moeda") {
    const caraName = client.cara === "gi" ? names.giName : names.lucasName;
    const coroaName = client.cara === "gi" ? names.lucasName : names.giName;
    const heads = rng() < 0.5;
    const side = heads ? "cara" : "coroa";
    const who = heads ? caraName : coroaName;
    const line = await generateLine({
      ...client,
      names,
      kind,
      tone,
      speaker,
      heat,
      detail: [guide, `${caraName} é cara. ${coroaName} é coroa. Caiu ${side}. ${who} conduz.`]
        .filter(Boolean)
        .join("\n"),
    });
    return `${heads ? "Cara" : "Coroa"}. ${who} conduz.\n${line}`;
  }

  const line = await generateLine({ ...client, names, kind, tone, speaker, heat, detail: guide ?? undefined });
  const title =
    kind === "dica"
      ? "Dica"
      : kind === "verdade"
        ? heat
          ? `Verdade · nível ${heat}`
          : "Verdade"
        : kind === "desafio"
          ? heat
            ? `Desafio · nível ${heat}`
            : "Desafio"
          : "Brincadeira";
  return `${title}\n${line}`;
}

export function toneForHeat(heat: Heat): Tone {
  if (heat === 1) return "romantico";
  if (heat === 2) return "misto";
  return "sexual";
}

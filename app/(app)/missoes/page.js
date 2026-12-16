"use client";

import { useEffect, useMemo, useState } from "react";
import { useApp } from "../AppContext";
import { MI, inputCls } from "@/components/ui";
import {
  getDateStr,
  toggleBoardCardState,
  MISSOES_VIEWS,
  missoesView,
  boardLabels,
  cardLabels,
  addBoardLabel,
  updateBoardLabel,
  removeBoardLabel,
  toggleCardLabel,
  BOARD_LABEL_COLORS,
  BOARD_LABELS_MAX,
  BOARD_LABEL_LEN,
  BOARD_CHECKS_MAX,
  BOARD_CHECK_LEN,
  cardChecks,
  cardCheckProgress,
} from "@/lib/state";
import Prancheta from "./Prancheta";
import { DndContext, MouseSensor, TouchSensor, useSensor, useSensors, closestCorners, DragOverlay, useDroppable } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

// Prioridade = ponto + PALAVRA. A versão só-ponto obrigava decorar a legenda de
// cores (e no daltônico não dizia nada); o texto sem fundo colorido resolve isso
// sem virar chip gritado — a cor fica no ponto e na tinta da palavra, e a etiqueta
// do usuário segue sendo o único elemento com fundo pintado.
const PRI = {
  1: { label: "Baixa", dot: "bg-outline", text: "text-on-surface-variant" },
  2: { label: "Média", dot: "bg-primary-container", text: "text-primary-container" },
  3: { label: "Alta", dot: "bg-error", text: "text-error" },
};
const uid = () => crypto.randomUUID();
const stop = (e) => e.stopPropagation();
const ddmm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

// ---------------------------------------------------------------- etiquetas

// Tinta legível sobre a cor da etiqueta: amarelo/lima/ciano com texto branco some.
const inkOn = (hex) => {
  const n = parseInt(String(hex).slice(1), 16);
  return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150 ? "#111113" : "#ffffff";
};

// Etiqueta com nome vira chip legível; sem nome vira barra de cor, do jeito do Trello.
// Barra pra tudo obrigaria decorar cores; chip pra tudo estoura a largura do card.
function LabelMark({ label, small = false }) {
  if (!label.text)
    return <span className={`rounded ${small ? "h-2 w-8" : "h-2 w-10"}`} style={{ background: label.color }} title="Etiqueta sem nome" />;
  return (
    <span
      className={`rounded font-medium leading-none truncate max-w-[160px] ${small ? "text-[10px] px-1.5 py-[3px]" : "text-[11px] px-2 py-1"}`}
      style={{ background: label.color, color: inkOn(label.color) }}
    >
      {label.text}
    </span>
  );
}

// Gerenciador de etiquetas do quadro. Editar aqui muda em TODO card — é o ponto da
// mudança, e a tela avisa isso por escrito antes de deixar apagar.
function LabelPopover({ card, colId, onClose, ctx, align = "right" }) {
  const { state, setState } = ctx;
  const cat = boardLabels(state);
  const on = new Set(card.labelIds || []);
  const [editing, setEditing] = useState(null); // id em edição | "new"
  const [draft, setDraft] = useState({ text: "", color: BOARD_LABEL_COLORS[0] });

  const openNew = () => {
    setDraft({ text: "", color: BOARD_LABEL_COLORS[cat.length % BOARD_LABEL_COLORS.length] });
    setEditing("new");
  };
  const openEdit = (l) => {
    setDraft({ text: l.text, color: l.color });
    setEditing(l.id);
  };
  const save = () => {
    if (editing === "new") {
      const id = uid();
      setState((prev) => toggleCardLabel(addBoardLabel(prev, { id, ...draft }), colId, card.id, id));
    } else {
      setState((prev) => updateBoardLabel(prev, editing, draft));
    }
    setEditing(null);
  };
  const drop = async (id) => {
    const ok = await ctx.confirm({
      title: "Excluir etiqueta do quadro?",
      body: "Ela sai deste e de todos os outros cards que a usam. Os cards continuam lá.",
      confirmLabel: "Excluir",
    });
    if (!ok) return;
    setState((prev) => removeBoardLabel(prev, id));
    setEditing(null);
  };

  // Esc fecha O POPOVER, não o cartão atrás dele. Registrado na fase de captura
  // com stopImmediatePropagation porque o modal também escuta Esc no window: sem
  // isso os dois fechavam de uma vez, e quem só queria sair da lista de etiquetas
  // perdia o cartão de vista.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return (
    <>
      <div className="fixed inset-0 z-[160]" onClick={onClose} />
      <div className={`absolute ${align === "left" ? "left-0" : "right-0"} top-full mt-2 z-[170] w-72 rounded-xl border border-outline-variant bg-surface-container-highest p-3 shadow-2xl shadow-black/25 animate-[fadeIn_.1s_ease-out]`}>
        <div className="flex items-center justify-between mb-2">
          <span className="text-[13px] font-semibold text-on-surface">Etiquetas</span>
          <button onClick={onClose} aria-label="Fechar" className="text-outline hover:text-on-surface transition">
            <MI name="close" className="text-base" />
          </button>
        </div>

        {editing ? (
          <div className="rounded-lg border border-outline-variant/60 p-2.5">
            <div className="flex flex-wrap gap-1.5 mb-2.5">
              {BOARD_LABEL_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => setDraft((d) => ({ ...d, color: c }))}
                  aria-label={`Cor ${c}`}
                  aria-pressed={draft.color === c}
                  className={`h-7 w-7 rounded-md transition ${draft.color === c ? "ring-2 ring-offset-2 ring-offset-surface-container-highest ring-on-surface" : "hover:scale-110"}`}
                  style={{ background: c }}
                />
              ))}
            </div>
            <input
              value={draft.text}
              onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
              onKeyDown={(e) => (e.key === "Enter" ? save() : e.key === "Escape" ? setEditing(null) : null)}
              maxLength={BOARD_LABEL_LEN}
              autoFocus
              placeholder="Nome (opcional)"
              aria-label="Nome da etiqueta"
              className={`${inputCls} w-full text-[13px] py-1.5`}
            />
            <div className="flex items-center gap-2 mt-2.5">
              <button onClick={save} className="px-3 py-1.5 rounded-lg bg-primary-container text-on-primary-container text-[12px] font-medium active:scale-95 transition">
                {editing === "new" ? "Criar" : "Salvar"}
              </button>
              <button onClick={() => setEditing(null)} className="text-[12px] text-on-surface-variant hover:text-on-surface transition">
                Cancelar
              </button>
              {editing !== "new" && (
                <button onClick={() => drop(editing)} className="ml-auto text-[12px] text-error hover:underline transition">
                  Excluir
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <ul className="space-y-1 max-h-64 overflow-y-auto ff-scroll pr-0.5">
              {cat.map((l) => {
                const active = on.has(l.id);
                return (
                  <li key={l.id} className="flex items-center gap-1">
                    <button
                      onClick={() => setState((prev) => toggleCardLabel(prev, colId, card.id, l.id))}
                      role="checkbox"
                      aria-checked={active}
                      className="flex-1 min-w-0 flex items-center gap-2 rounded-lg px-1 py-1 hover:bg-surface-variant/50 transition text-left"
                    >
                      <MI name={active ? "check_box" : "check_box_outline_blank"} className={`text-lg shrink-0 ${active ? "text-primary-container" : "text-outline"}`} />
                      <span
                        className="flex-1 min-w-0 truncate rounded px-2.5 py-1.5 text-[13px] font-medium hover:brightness-95 transition"
                        style={{ background: l.color, color: inkOn(l.color) }}
                      >
                        {l.text || "\u00a0"}
                      </span>
                    </button>
                    <button onClick={() => openEdit(l)} aria-label={`Editar etiqueta ${l.text || l.color}`} className="p-1 text-outline hover:text-on-surface transition shrink-0">
                      <MI name="edit" className="text-base" />
                    </button>
                  </li>
                );
              })}
              {cat.length === 0 && <li className="px-2 py-3 text-[12px] text-outline">Nenhuma etiqueta ainda. Crie uma e ela fica disponível pra todos os cards.</li>}
            </ul>
            <button
              onClick={openNew}
              disabled={cat.length >= BOARD_LABELS_MAX}
              className="mt-2 w-full py-2 rounded-lg bg-surface-variant/60 text-[12px] font-medium text-on-surface-variant hover:bg-surface-variant hover:text-on-surface disabled:opacity-40 transition"
            >
              {cat.length >= BOARD_LABELS_MAX ? `Limite de ${BOARD_LABELS_MAX} etiquetas` : "Criar etiqueta"}
            </button>
          </>
        )}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- card

// Prioridade legível em qualquer lugar (tile, linha, chip do layout FOCO).
function PriTag({ priority, small = false }) {
  const p = PRI[priority] || PRI[2];
  return (
    <span
      title={`Prioridade ${p.label.toLowerCase()}`}
      className={`flex items-center gap-1 shrink-0 font-medium ${small ? "text-[10px]" : "text-[11px]"} ${p.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${p.dot}`} />
      {p.label}
    </span>
  );
}

// Selo da frente do cartão, no formato dos do Trello: ícone + número, e preenchido
// quando o estado é "pronto" (checklist fechada, prazo cumprido) ou "atrasado".
const BADGE = "flex items-center gap-1 shrink-0 rounded px-1.5 py-0.5 tabular-nums font-medium";
const badgeSize = (small) => (small ? "text-[10px]" : "text-[11px]");

// Avanço da checklist visto de fora do cartão: checklist que só existe com o cartão
// aberto não ajuda a escolher o que fazer agora.
function ChecksBadge({ card, small = false }) {
  const p = cardCheckProgress(card);
  if (!p) return null;
  return (
    <span
      title={`Checklist: ${p.done} de ${p.total}`}
      className={`${BADGE} ${badgeSize(small)} ${p.complete ? "bg-primary-container text-on-primary-container" : "text-on-surface-variant"}`}
    >
      <MI name="check_box" className={small ? "text-[12px]" : "text-[14px]"} />
      {p.done}/{p.total}
    </span>
  );
}

function DueBadge({ due, done, small = false }) {
  const today = getDateStr(0);
  const late = !done && due < today;
  const now = !done && due === today;
  const tone = done
    ? "bg-primary-container text-on-primary-container"
    : late
      ? "bg-error text-on-error"
      : now
        ? "bg-error-container text-on-error-container"
        : "text-on-surface-variant";
  return (
    <span className={`${BADGE} ${badgeSize(small)} ${tone}`} title={done ? "Concluído" : late ? "Atrasado" : now ? "Vence hoje" : "Prazo"}>
      <MI name={done ? "event_available" : late ? "event_busy" : "schedule"} className={small ? "text-[12px]" : "text-[14px]"} /> {ddmm(due)}
    </span>
  );
}

// Barra fina de avanço: o 3/7 diz o número, a barra diz o quanto falta num relance.
function CheckBar({ card, className = "" }) {
  const p = cardCheckProgress(card);
  if (!p) return null;
  return (
    <div className={`h-1 rounded-full bg-surface-variant overflow-hidden ${className}`}>
      <div className="h-full rounded-full bg-primary-container transition-all" style={{ width: `${Math.round((p.done / p.total) * 100)}%` }} />
    </div>
  );
}

function CardTile({ card, labels, onToggleDone, dragging }) {
  return (
    <div
      // highest sobre coluna low: o cartão é a peça mais clara (branca no claro,
      // elevada no escuro), igual Trello. O lowest é quase preto e virava buraco.
      className={`group/card overflow-hidden rounded-lg border bg-surface-container-highest shadow-sm transition ${
        card.done ? "border-primary-container/40" : "border-outline-variant/40"
      } ${dragging ? "opacity-40" : "hover:border-outline hover:shadow-md"}`}
    >
      {card.cover && <div className="h-8" style={{ background: card.cover }} />}
      <div className="px-3 pt-2.5 pb-2">
        {labels.length > 0 && <div className="flex flex-wrap items-center gap-1 mb-2">{labels.map((l) => <LabelMark key={l.id} label={l} />)}</div>}
        <div className="flex items-start gap-2">
          {/* Círculo só aparece no hover (ou concluído), igual Trello: sempre visível
              ele competia com o título em todo cartão do quadro */}
          <button
            onPointerDown={stop}
            onClick={(e) => { e.stopPropagation(); onToggleDone(); }}
            aria-label={card.done ? "Reabrir cartão" : "Concluir cartão"}
            className={`shrink-0 mt-px transition ${card.done ? "" : "md:opacity-0 md:group-hover/card:opacity-100 focus:opacity-100"}`}
          >
            <MI name={card.done ? "check_circle" : "radio_button_unchecked"} fill={card.done} className={`text-[18px] ${card.done ? "text-primary-container" : "text-outline hover:text-on-surface-variant"}`} />
          </button>
          <p className={`flex-1 min-w-0 break-words text-[13.5px] leading-snug ${card.done ? "line-through text-on-surface-variant" : "text-on-surface"}`}>{card.text}</p>
        </div>
        {(card.due || card.desc || card.archived || cardChecks(card).length > 0 || card.priority !== 2) && (
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            {card.due && <DueBadge due={card.due} done={card.done} />}
            {card.desc && <MI name="subject" className="text-on-surface-variant text-[16px]" title="Tem descrição" />}
            <ChecksBadge card={card} />
            {card.priority !== 2 && <PriTag priority={card.priority} />}
            {card.archived && <MI name="inventory_2" className="text-outline text-[15px]" title="Arquivado" />}
          </div>
        )}
        <CheckBar card={card} className="mt-2" />
      </div>
    </div>
  );
}

// Linha da visão em lista: uma altura de linha, metadados à direita. O tile de três
// linhas empilhado na vertical desperdiçava a tela inteira em espaço vazio.
function CardRow({ card, labels, onToggleDone, dragging }) {
  return (
    <div
      className={`flex items-center gap-2.5 rounded-lg border bg-surface-container-highest px-3 py-2 transition ${
        card.done ? "border-primary-container/40" : "border-outline-variant/40"
      } ${dragging ? "opacity-40" : "hover:border-outline"}`}
      style={card.cover ? { boxShadow: `inset 3px 0 0 ${card.cover}` } : undefined}
    >
      <button onPointerDown={stop} onClick={(e) => { e.stopPropagation(); onToggleDone(); }} aria-label={card.done ? "Reabrir cartão" : "Concluir cartão"} className="shrink-0">
        <MI name={card.done ? "check_circle" : "radio_button_unchecked"} fill={card.done} className={`text-lg ${card.done ? "text-primary-container" : "text-outline"}`} />
      </button>
      <PriTag priority={card.priority} small />
      <p className={`flex-1 min-w-0 truncate text-[13px] ${card.done ? "line-through text-on-surface-variant" : "text-on-surface"}`}>{card.text}</p>
      {labels.length > 0 && <span className="hidden sm:flex items-center gap-1 shrink-0">{labels.map((l) => <LabelMark key={l.id} label={l} small />)}</span>}
      {cardChecks(card).length > 0 && <CheckBar card={card} className="hidden sm:block w-16 shrink-0" />}
      <ChecksBadge card={card} small />
      {card.desc && <MI name="subject" className="text-outline text-[14px] shrink-0" title="Tem descrição" />}
      {card.due && <DueBadge due={card.due} done={card.done} small />}
    </div>
  );
}

function SortableCard({ card, labels, onToggleDone, onOpen, compact }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: card.id });
  const Body = compact ? CardRow : CardTile;
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      onClick={onOpen}
      className={`cursor-grab active:cursor-grabbing ${compact ? "mb-1.5" : "mb-2"}`}
    >
      <Body card={card} labels={labels} onToggleDone={onToggleDone} dragging={isDragging} />
    </div>
  );
}

// ---------------------------------------------------------------- coluna

// Compositor no rodapé da lista, do jeito do Trello: um link discreto que vira campo.
// Input sempre aberto em toda coluna enchia o quadro de caixas vazias competindo com
// os cards. Fica aberto entre adições — quem cria um card costuma criar três.
function Composer({ colId, onAdd }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const submit = () => {
    const t = text.trim();
    if (!t) return setOpen(false);
    onAdd(colId, t);
    setText("");
  };
  if (!open)
    return (
      <button
        onClick={() => setOpen(true)}
        className="mt-1 w-full flex items-center gap-1.5 rounded-lg px-2 py-2 text-left text-[13px] font-medium text-on-surface-variant hover:bg-surface-variant/50 hover:text-on-surface transition"
      >
        <MI name="add" className="text-lg" /> Adicionar um cartão
      </button>
    );
  return (
    <div className="mt-1">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          } else if (e.key === "Escape") {
            setText("");
            setOpen(false);
          }
        }}
        rows={2}
        autoFocus
        placeholder="Título do cartão. Enter adiciona."
        aria-label="Título do novo cartão"
        className={`${inputCls} w-full text-[13px] resize-none`}
      />
      <div className="flex items-center gap-2 mt-1.5">
        <button onClick={submit} className="px-3 py-1.5 rounded-lg bg-primary-container text-on-primary-container text-[12px] font-medium active:scale-95 transition">
          Adicionar cartão
        </button>
        <button onClick={() => { setText(""); setOpen(false); }} aria-label="Fechar" className="text-outline hover:text-on-surface transition">
          <MI name="close" className="text-lg" />
        </button>
      </div>
    </div>
  );
}

function Column({ col, totalCount, hiddenCount, canAdd, compact, ctx }) {
  const { setNodeRef, isOver } = useDroppable({ id: col.id });
  const { renameColumn, removeColumn, toggleDone, openCard, addCard, labelsOf } = ctx;
  return (
    // Lista de largura fixa no quadro, largura cheia empilhada na visão em lista.
    // O dnd-kit não liga pro layout, então arrastar funciona igual nos dois.
    <div
      className={`group/col rounded-xl bg-surface-container-low border transition ${compact ? "w-full p-3" : "w-[286px] shrink-0 flex flex-col max-h-full p-2.5"} ${
        isOver ? "border-primary/50 bg-surface-container-high" : "border-outline-variant/50"
      }`}
    >
      <div className={`flex items-center gap-1.5 px-1 ${compact ? "mb-2" : "mb-2"}`}>
        <input
          value={col.name}
          onChange={(e) => renameColumn(col.id, e.target.value)}
          aria-label="Nome da lista"
          maxLength={60}
          className="flex-1 min-w-0 bg-transparent rounded px-1.5 py-1 text-[13px] font-semibold text-on-surface outline-none hover:bg-surface-variant/40 focus:bg-surface-variant/60 focus:ring-1 focus:ring-primary/40 transition"
        />
        <span className="shrink-0 rounded-full bg-surface-variant px-2 py-0.5 text-[10px] font-bold tabular-nums text-on-surface-variant">{col.cards.length}</span>
        <button
          onClick={() => removeColumn(col.id, col.name, totalCount)}
          aria-label="Excluir lista"
          title="Excluir lista"
          className="shrink-0 p-1 rounded text-outline opacity-0 group-hover/col:opacity-100 focus:opacity-100 hover:text-error hover:bg-error/10 transition"
        >
          <MI name="delete" className="text-base" />
        </button>
      </div>

      <div ref={setNodeRef} className={`flex flex-col min-h-[8px] ${compact ? "" : "overflow-y-auto ff-scroll pr-0.5 flex-1"}`}>
        <SortableContext items={col.cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
          {col.cards.map((card) => (
            <SortableCard
              key={card.id}
              card={card}
              labels={labelsOf(card)}
              compact={compact}
              onToggleDone={() => toggleDone(col.id, card.id)}
              onOpen={() => openCard(col.id, card.id)}
            />
          ))}
        </SortableContext>
        {col.cards.length === 0 && (
          <div className={`rounded-lg border border-dashed border-outline-variant/40 text-center text-[11px] text-outline ${compact ? "p-2.5" : "p-3"}`}>
            {hiddenCount > 0 ? `${hiddenCount} escondido(s) pelo filtro` : canAdd ? "Solte um cartão aqui" : "Nada arquivado aqui"}
          </div>
        )}
        {col.cards.length > 0 && hiddenCount > 0 && (
          <p className="px-1 pt-1 text-[10px] text-outline">{hiddenCount} escondido(s) pelo filtro</p>
        )}
      </div>

      {canAdd && <Composer colId={col.id} onAdd={addCard} />}
    </div>
  );
}

function AddList({ onAdd, compact }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const submit = () => {
    const n = name.trim();
    if (!n) return setOpen(false);
    onAdd(n);
    setName("");
  };
  if (!open)
    return (
      <button
        onClick={() => setOpen(true)}
        className={`flex items-center gap-1.5 rounded-xl border border-dashed border-outline-variant/50 px-3 py-2.5 text-[13px] font-medium text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition ${
          compact ? "w-full justify-center" : "w-[286px] shrink-0 self-start"
        }`}
      >
        <MI name="add" className="text-lg" /> Adicionar outra lista
      </button>
    );
  return (
    <div className={`rounded-xl bg-surface-container border border-outline-variant/50 p-2.5 ${compact ? "w-full" : "w-[286px] shrink-0 self-start"}`}>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => (e.key === "Enter" ? submit() : e.key === "Escape" ? (setName(""), setOpen(false)) : null)}
        autoFocus
        maxLength={60}
        placeholder="Nome da lista"
        aria-label="Nome da nova lista"
        className={`${inputCls} w-full text-[13px] py-1.5`}
      />
      <div className="flex items-center gap-2 mt-2">
        <button onClick={submit} className="px-3 py-1.5 rounded-lg bg-primary-container text-on-primary-container text-[12px] font-medium active:scale-95 transition">
          Adicionar lista
        </button>
        <button onClick={() => { setName(""); setOpen(false); }} aria-label="Fechar" className="text-outline hover:text-on-surface transition">
          <MI name="close" className="text-lg" />
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- card aberto

// ============================================================================
// DETALHE DO CARTÃO — DUAS COLUNAS, NO MOLDE DO TRELLO
//
// Principal à esquerda, na ordem em que as coisas são olhadas: etiquetas, prazo e
// prioridade numa linha só de metadados, descrição, checklist. À direita a barra
// de "adicionar ao cartão" e "ações" — o que se faz UMA vez por cartão fica fora
// do caminho do que se edita o tempo todo. Excluir fica por último na barra,
// longe do texto, porque não pode ficar a um clique errado do que se digitava.
// No celular a barra desce pra baixo do conteúdo.
// ============================================================================

const SIDE_BTN = "w-full flex items-center gap-2 rounded-md bg-surface-variant/60 px-2.5 py-1.5 text-left text-[13px] font-medium text-on-surface hover:bg-surface-variant transition";
const SECTION_H = "flex items-center gap-2 text-[14px] font-semibold text-on-surface";

function DoneToggle({ card, colId, ctx }) {
  return (
    <button
      onClick={() => ctx.toggleDone(colId, card.id)}
      role="switch"
      aria-checked={card.done}
      aria-label={card.done ? "Reabrir cartão" : "Concluir cartão"}
      className="mt-0.5 shrink-0"
    >
      <MI
        name={card.done ? "check_circle" : "radio_button_unchecked"}
        fill={card.done}
        className={`text-2xl ${card.done ? "text-primary-container" : "text-outline hover:text-on-surface"}`}
      />
    </button>
  );
}

// textarea, não input: título de cartão passa de uma linha e cortar o resto fora
// da vista faria o usuário perder o que ele mesmo escreveu
function TitleField({ card, colId, ctx }) {
  return (
    <textarea
      value={card.text}
      onChange={(e) => ctx.updateCard(colId, card.id, { text: e.target.value })}
      rows={1}
      maxLength={280}
      aria-label="Título do cartão"
      className="w-full resize-none bg-transparent text-[20px] font-semibold leading-snug text-on-surface outline-none rounded px-1 -mx-1 hover:bg-surface-variant/30 focus:bg-surface-variant/40 transition [field-sizing:content]"
    />
  );
}

function DescField({ card, colId, ctx }) {
  return (
    <textarea
      value={card.desc || ""}
      onChange={(e) => ctx.updateCard(colId, card.id, { desc: e.target.value })}
      rows={5}
      maxLength={2000}
      placeholder="Adicione uma descrição mais detalhada: links, passos, contexto..."
      aria-label="Descrição do cartão"
      className={`${inputCls} w-full resize-y text-[13px]`}
    />
  );
}

// ---- checklist ----
// Sem modo de edição separado: caixa, texto editável no lugar, remover. Checklist
// se mexe ENQUANTO se trabalha, e um botão "editar lista" entre a intenção e o
// clique é atrito puro. O X aparece no hover no desktop e fica visível (fraco) no
// toque, onde hover não existe. "Ocultar marcados" é local: é jeito de olhar,
// não dado do cartão.
function ChecklistField({ card, colId, ctx }) {
  const items = cardChecks(card);
  const prog = cardCheckProgress(card);
  const [draft, setDraft] = useState("");
  const [hideDone, setHideDone] = useState(false);
  const full = items.length >= BOARD_CHECKS_MAX;
  const pct = prog ? Math.round((prog.done / prog.total) * 100) : 0;
  const shown = hideDone ? items.filter((i) => !i.done) : items;
  const add = () => {
    const t = draft.trim();
    if (!t) return;
    ctx.addCheck(colId, card.id, t);
    setDraft("");
  };
  return (
    <section>
      <div className="flex items-center justify-between gap-2 mb-2">
        <h3 className={SECTION_H}>
          <MI name="check_box" className="text-lg text-on-surface-variant" /> Checklist
        </h3>
        {prog && prog.done > 0 && (
          <button onClick={() => setHideDone((v) => !v)} className="rounded-md bg-surface-variant/60 px-2.5 py-1 text-[12px] font-medium text-on-surface hover:bg-surface-variant transition">
            {hideDone ? `Mostrar marcados (${prog.done})` : "Ocultar marcados"}
          </button>
        )}
      </div>
      <div className="flex items-center gap-2.5 mb-2">
        <span className={`w-9 shrink-0 text-right text-[11px] tabular-nums ${prog?.complete ? "text-primary-container font-semibold" : "text-on-surface-variant"}`}>{pct}%</span>
        <div className="flex-1 h-2 bg-surface-variant rounded-full overflow-hidden">
          <div className="h-full bg-primary-container rounded-full transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>
      {hideDone && prog?.complete && <p className="pl-11 mb-1.5 text-[12px] text-on-surface-variant">Tudo marcado.</p>}
      {shown.length > 0 && (
        <ul className="space-y-0.5 mb-1.5">
          {shown.map((it) => (
            <li key={it.id} className="flex items-center gap-2 group rounded-md pl-2.5 pr-1 py-0.5 hover:bg-surface-variant/30">
              <button
                onClick={() => ctx.toggleCheck(colId, card.id, it.id)}
                role="checkbox"
                aria-checked={it.done}
                aria-label={it.text}
                className="shrink-0 w-6"
              >
                <MI
                  name={it.done ? "check_box" : "check_box_outline_blank"}
                  fill={it.done}
                  className={`text-lg ${it.done ? "text-primary-container" : "text-outline hover:text-on-surface-variant"}`}
                />
              </button>
              <input
                value={it.text}
                onChange={(e) => ctx.renameCheck(colId, card.id, it.id, e.target.value)}
                maxLength={BOARD_CHECK_LEN}
                aria-label="Item da checklist"
                className={`flex-1 min-w-0 bg-transparent outline-none rounded px-1 -mx-1 py-1 text-[13px] transition focus:bg-surface-variant/40 ${
                  it.done ? "line-through text-on-surface-variant" : "text-on-surface"
                }`}
              />
              <button
                onClick={() => ctx.removeCheck(colId, card.id, it.id)}
                aria-label="Remover item"
                className="shrink-0 p-0.5 text-outline hover:text-error transition opacity-60 md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100"
              >
                <MI name="close" className="text-sm" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-1.5 pl-11">
        <input
          id={`check-new-${card.id}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          disabled={full}
          maxLength={BOARD_CHECK_LEN}
          placeholder={full ? `Limite de ${BOARD_CHECKS_MAX} itens` : "Adicionar um item..."}
          aria-label="Novo item da checklist"
          className={`${inputCls} flex-1 min-w-0 text-[13px] py-1.5 disabled:opacity-50`}
        />
        <button
          onClick={add}
          disabled={full || !draft.trim()}
          className="shrink-0 px-3 py-1.5 rounded-md bg-primary-container text-on-primary-container text-[12px] font-medium active:scale-95 disabled:opacity-40 transition"
        >
          Adicionar
        </button>
      </div>
    </section>
  );
}

function DueField({ card, colId, ctx }) {
  return (
    <div className="flex items-center gap-1.5">
      <input
        type="date"
        value={card.due || ""}
        onChange={(e) => ctx.updateCard(colId, card.id, { due: e.target.value })}
        aria-label="Prazo"
        className={`${inputCls} text-[12px] py-1.5`}
      />
      {card.due && <DueBadge due={card.due} done={card.done} />}
    </div>
  );
}

// três pastilhas lado a lado; o ponto colorido e a tinta da palavra carregam a escala
function PriorityPicker({ card, colId, ctx }) {
  return (
    <div className="flex gap-0.5 rounded-md bg-surface-variant/50 p-0.5">
      {[1, 2, 3].map((pv) => {
        const active = (card.priority || 2) === pv;
        return (
          <button
            key={pv}
            onClick={() => ctx.updateCard(colId, card.id, { priority: pv })}
            aria-pressed={active}
            className={`flex items-center justify-center gap-1.5 rounded px-2.5 py-1 text-[12px] font-medium transition ${
              active ? `bg-surface-container-high shadow-sm ${PRI[pv].text}` : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${PRI[pv].dot}`} />
            {PRI[pv].label}
          </button>
        );
      })}
    </div>
  );
}

// botão + popover de etiquetas. O wrapper `relative` é o que ancora o popover.
function LabelButton({ card, colId, ctx, align, className, children }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className={className}>
        {children}
      </button>
      {open && <LabelPopover card={card} colId={colId} onClose={() => setOpen(false)} ctx={ctx} align={align} />}
    </div>
  );
}

// Capa: faixa de cor no topo do cartão, pra achar um cartão no quadro de longe.
// Inline na barra (não popover): são 10 bolinhas, cabem ali.
function CoverPicker({ card, colId, ctx }) {
  return (
    <div className="grid grid-cols-5 gap-1.5 rounded-md border border-outline-variant/60 p-2">
      {BOARD_LABEL_COLORS.map((c) => (
        <button
          key={c}
          onClick={() => ctx.updateCard(colId, card.id, { cover: c })}
          aria-label={`Capa ${c}`}
          aria-pressed={card.cover === c}
          className={`h-6 rounded transition ${card.cover === c ? "ring-2 ring-offset-1 ring-offset-surface-container ring-on-surface" : "hover:scale-105"}`}
          style={{ background: c }}
        />
      ))}
      {card.cover && (
        <button onClick={() => ctx.updateCard(colId, card.id, { cover: "" })} className="col-span-5 mt-0.5 text-[12px] text-on-surface-variant hover:text-on-surface transition">
          Remover capa
        </button>
      )}
    </div>
  );
}

const MetaLabel = ({ children }) => <p className="mb-1.5 text-[12px] font-medium text-on-surface-variant">{children}</p>;

function CardModal({ card, colId, colName, ctx }) {
  const { closeCard } = ctx;
  const labels = ctx.labelsOf(card);
  const [coverOpen, setCoverOpen] = useState(false);

  // Escape fecha, menos quando um popover está aberto por cima — daí ele fecha
  // primeiro. Cada popover cuida do seu, então aqui basta o cartão.
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && closeCard();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeCard]);

  return (
    <div
      // véu mais leve + desfoque em vez de chapa preta: o preto sólido a 60%
      // achatava o quadro atrás num retângulo morto
      className="fixed inset-0 z-[150] flex items-start justify-center overflow-y-auto ff-scroll bg-black/40 backdrop-blur-sm p-4 py-10 animate-[fadeIn_.1s_ease-out]"
      onClick={closeCard}
      role="dialog"
      aria-label="Detalhes do cartão"
    >
      {/* container (não container-lowest): o lowest é preto de fato, e é nele que
          se passa o tempo mexendo no cartão */}
      <div className="w-full max-w-3xl rounded-2xl border border-outline-variant bg-surface-container shadow-2xl shadow-black/25" onClick={stop}>
        {card.cover && <div className="h-24 rounded-t-2xl" style={{ background: card.cover }} />}

        {/* cabeça: estado + título + de onde ele veio (e pra onde mover) */}
        <div className="flex items-start gap-3 p-4 sm:px-6 sm:pt-5 sm:pb-3">
          <DoneToggle card={card} colId={colId} ctx={ctx} />
          <div className="flex-1 min-w-0">
            <TitleField card={card} colId={colId} ctx={ctx} />
            <p className="mt-1 px-1 flex items-center gap-1 text-[12px] text-on-surface-variant">
              na lista
              <select
                value={colId}
                onChange={(e) => ctx.moveCard(colId, card.id, e.target.value)}
                aria-label="Mover para a lista"
                className="rounded bg-surface-variant/60 px-1.5 py-0.5 text-[12px] font-medium text-on-surface outline-none hover:bg-surface-variant cursor-pointer"
              >
                {ctx.columns.map((c) => (
                  <option key={c.id} value={c.id}>{c.id === colId ? colName : c.name}</option>
                ))}
              </select>
              {card.archived && <span className="ml-1 rounded bg-surface-variant px-1.5 py-0.5 text-[11px]">arquivado</span>}
            </p>
          </div>
          <button onClick={closeCard} aria-label="Fechar" className="shrink-0 p-1 rounded-md text-outline hover:text-on-surface hover:bg-surface-variant/50 transition">
            <MI name="close" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1fr_176px] gap-6 px-4 pb-5 sm:px-6">
          <div className="min-w-0 space-y-6 md:pl-9">
            <div className="flex flex-wrap gap-x-6 gap-y-4">
              {labels.length > 0 && (
                <div>
                  <MetaLabel>Etiquetas</MetaLabel>
                  <div className="flex flex-wrap items-center gap-1">
                    {labels.map((l) => <LabelMark key={l.id} label={l} />)}
                    <LabelButton card={card} colId={colId} ctx={ctx} align="left" className="h-6 w-7 grid place-items-center rounded bg-surface-variant/60 text-on-surface-variant hover:bg-surface-variant transition">
                      <MI name="add" className="text-base" />
                    </LabelButton>
                  </div>
                </div>
              )}
              <div>
                <MetaLabel>Prazo</MetaLabel>
                <DueField card={card} colId={colId} ctx={ctx} />
              </div>
              <div>
                <MetaLabel>Prioridade</MetaLabel>
                <PriorityPicker card={card} colId={colId} ctx={ctx} />
              </div>
            </div>

            <section>
              <h3 className={`${SECTION_H} mb-2`}>
                <MI name="subject" className="text-lg text-on-surface-variant" /> Descrição
              </h3>
              <DescField card={card} colId={colId} ctx={ctx} />
            </section>

            <ChecklistField key={card.id} card={card} colId={colId} ctx={ctx} />
          </div>

          <aside className="space-y-5">
            <div className="space-y-1.5">
              <MetaLabel>Adicionar ao cartão</MetaLabel>
              <LabelButton card={card} colId={colId} ctx={ctx} className={SIDE_BTN}>
                <MI name="label" className="text-base" /> Etiquetas
              </LabelButton>
              <button onClick={() => document.getElementById(`check-new-${card.id}`)?.focus()} className={SIDE_BTN}>
                <MI name="check_box" className="text-base" /> Checklist
              </button>
              <button onClick={() => setCoverOpen((v) => !v)} aria-expanded={coverOpen} className={SIDE_BTN}>
                <MI name="palette" className="text-base" /> Capa
              </button>
              {coverOpen && <CoverPicker card={card} colId={colId} ctx={ctx} />}
            </div>
            <div className="space-y-1.5">
              <MetaLabel>Ações</MetaLabel>
              <button onClick={() => ctx.copyCard(colId, card.id)} className={SIDE_BTN}>
                <MI name="content_copy" className="text-base" /> Copiar
              </button>
              <button onClick={() => ctx.updateCard(colId, card.id, { archived: !card.archived })} className={SIDE_BTN}>
                <MI name={card.archived ? "unarchive" : "archive"} className="text-base" />
                {card.archived ? "Desarquivar" : "Arquivar"}
              </button>
              <button
                onClick={async () => {
                  if (await ctx.confirm({ title: "Excluir cartão?", body: "Não dá pra desfazer. Se quiser só tirar do quadro, use Arquivar.", confirmLabel: "Excluir" }))
                    ctx.removeCard(colId, card.id);
                }}
                className={`${SIDE_BTN} !bg-error/10 !text-error hover:!bg-error/20`}>
                <MI name="delete" className="text-base" /> Excluir
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

// Seletor de formato. Extraído porque a prancheta também precisa dele, e ela não
// tem barra de busca/etiqueta/arquivo pra pendurar o seletor dentro.
function ViewSwitch({ view, setView }) {
  return (
    <div className="flex items-center gap-0.5 rounded-lg border border-outline-variant p-0.5" role="group" aria-label="Formato do quadro">
      {MISSOES_VIEWS.map((v) => (
        <button
          key={v.id}
          onClick={() => setView(v.id)}
          aria-pressed={view === v.id}
          title={v.label}
          className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition ${
            view === v.id ? "bg-primary/15 text-primary" : "text-on-surface-variant hover:bg-surface-container-high"
          }`}
        >
          <MI name={v.icon} className="text-base" /> {v.label}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- página

export default function MissoesPage() {
  const { state, setState, confirm } = useApp();
  const columns = state.board?.columns || [];
  const cat = boardLabels(state);

  const [activeCard, setActiveCard] = useState(null);
  const [editing, setEditing] = useState(null); // { colId, cardId }
  const [showArchived, setShowArchived] = useState(false); // arquivo é uma visão do mesmo quadro
  const [query, setQuery] = useState("");
  const [labelFilter, setLabelFilter] = useState([]); // ids; vazio = tudo

  // Formato escolhido pelo usuário. Fica em settings (não em useState) porque a
  // escolha é preferência, não estado de tela: tem que sobreviver ao reload.
  const view = missoesView(state.settings?.missoesView);
  const isList = view === "lista";
  const isCanvas = view === "prancheta";
  const canvasPageCount = (state.canvasPages || []).length;
  const setView = (id) => setState((prev) => ({ ...prev, settings: { ...prev.settings, missoesView: id } }));

  const setCols = (fn) => setState((prev) => ({ ...prev, board: { ...prev.board, columns: fn(prev.board?.columns || []) } }));
  const labelsOf = (card) => cardLabels(state, card);

  const addColumn = (name) => setCols((cols) => [...cols, { id: uid(), name, cards: [] }]);
  const renameColumn = (id, name) => setCols((cols) => cols.map((c) => (c.id === id ? { ...c, name } : c)));
  async function removeColumn(id, name, count) {
    if (count > 0) {
      const ok = await confirm({ title: "Excluir lista?", body: `"${name}" e seus ${count} cartão(ões) serão removidos.`, confirmLabel: "Excluir" });
      if (!ok) return;
    }
    setCols((cols) => cols.filter((c) => c.id !== id));
  }
  const addCard = (colId, text) =>
    setCols((cols) =>
      cols.map((c) => (c.id === colId ? { ...c, cards: [...c.cards, { id: uid(), text, priority: 2, done: false, due: "", desc: "", labelIds: [], archived: false, checks: [] }] } : c))
    );
  const removeCard = (colId, cardId) => {
    setCols((cols) => cols.map((c) => (c.id === colId ? { ...c, cards: c.cards.filter((x) => x.id !== cardId) } : c)));
    setEditing(null);
  };
  const updateCard = (colId, cardId, patch) =>
    setCols((cols) => cols.map((c) => (c.id === colId ? { ...c, cards: c.cards.map((x) => (x.id === cardId ? { ...x, ...patch } : x)) } : c)));

  // ---- checklist do cartão ----
  // Tudo por cima de `updateCard`: um caminho só de mutação pro cartão, então o
  // quadro não ganha um segundo jeito de escrever card que possa divergir.
  const patchChecks = (colId, cardId, fn) =>
    setCols((cols) =>
      cols.map((c) =>
        c.id === colId ? { ...c, cards: c.cards.map((x) => (x.id === cardId ? { ...x, checks: fn(cardChecks(x)) } : x)) } : c
      )
    );
  const addCheck = (colId, cardId, text) =>
    patchChecks(colId, cardId, (items) =>
      items.length >= BOARD_CHECKS_MAX ? items : [...items, { id: uid(), text: text.slice(0, BOARD_CHECK_LEN), done: false }]
    );
  const toggleCheck = (colId, cardId, checkId) =>
    patchChecks(colId, cardId, (items) => items.map((i) => (i.id === checkId ? { ...i, done: !i.done } : i)));
  const renameCheck = (colId, cardId, checkId, text) =>
    patchChecks(colId, cardId, (items) => items.map((i) => (i.id === checkId ? { ...i, text: text.slice(0, BOARD_CHECK_LEN) } : i)));
  const removeCheck = (colId, cardId, checkId) => patchChecks(colId, cardId, (items) => items.filter((i) => i.id !== checkId));
  // Mover pela lista do cabeçalho do cartão: vai pro fim da lista de destino, como
  // no Trello. O cartão aberto segue o movimento (editing aponta pra coluna nova).
  const moveCard = (from, cardId, to) => {
    if (from === to) return;
    setCols((cols) => {
      const card = cols.find((c) => c.id === from)?.cards.find((k) => k.id === cardId);
      if (!card) return cols;
      return cols.map((c) =>
        c.id === from ? { ...c, cards: c.cards.filter((k) => k.id !== cardId) } : c.id === to ? { ...c, cards: [...c.cards, card] } : c
      );
    });
    setEditing({ colId: to, cardId });
  };
  // Copia logo abaixo do original. Ids novos gerados aqui, fora do updater (que
  // pode rodar duas vezes), inclusive os da checklist.
  const copyCard = (colId, cardId) => {
    const src = columns.find((c) => c.id === colId)?.cards.find((k) => k.id === cardId);
    if (!src) return;
    const copy = { ...src, id: uid(), text: `${src.text} (cópia)`.slice(0, 280), ...(src.checks ? { checks: src.checks.map((i) => ({ ...i, id: uid() })) } : {}) };
    setCols((cols) =>
      cols.map((c) => {
        if (c.id !== colId) return c;
        const i = c.cards.findIndex((k) => k.id === cardId);
        const nc = [...c.cards];
        nc.splice(i + 1, 0, copy);
        return { ...c, cards: nc };
      })
    );
  };
  // reducer compartilhado com /foco — a regra de mover pra coluna de concluídos vive em um lugar
  const toggleDone = (colId, cardId) => setState((prev) => toggleBoardCardState(prev, colId, cardId));

  // ---- arquivo ----
  // Card arquivado ganha a marca `archived` e sai da visão normal; nada é apagado, então
  // espelho no Mapa continua resolvendo e o histórico fica.
  const doneOpen = columns.reduce((n, c) => n + c.cards.filter((k) => k.done && !k.archived).length, 0);
  const archivedCount = columns.reduce((n, c) => n + c.cards.filter((k) => k.archived).length, 0);
  const activeCards = columns.reduce((s, c) => s + c.cards.filter((k) => !k.archived).length, 0);

  async function archiveDone() {
    if (!doneOpen) return;
    const ok = await confirm({
      title: `Arquivar ${doneOpen} cartão(ões) concluído(s)?`,
      body: "Eles saem do quadro mas continuam guardados — dá pra consultar e restaurar em Arquivados.",
      confirmLabel: "Arquivar",
    });
    if (!ok) return;
    setCols((cols) => cols.map((c) => ({ ...c, cards: c.cards.map((k) => (k.done && !k.archived ? { ...k, archived: true } : k)) })));
  }

  // ---- filtro (só visão; nenhuma mutação passa por aqui) ----
  const q = query.trim().toLowerCase();
  const filterOn = !!q || labelFilter.length > 0;
  const matches = (k) => {
    // a checklist entra na busca: item digitado ali é conteúdo do cartão como
    // qualquer outro, e ficar de fora fazia a busca mentir
    if (q && !`${k.text} ${k.desc || ""} ${cardChecks(k).map((i) => i.text).join(" ")}`.toLowerCase().includes(q)) return false;
    if (labelFilter.length && !labelFilter.every((id) => (k.labelIds || []).includes(id))) return false;
    return true;
  };
  const viewCols = useMemo(
    () =>
      columns.map((c) => {
        const inScope = c.cards.filter((k) => (showArchived ? k.archived : !k.archived));
        const shown = inScope.filter(matches);
        return { id: c.id, name: c.name, cards: shown, hidden: inScope.length - shown.length, total: c.cards.length };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [columns, showArchived, q, labelFilter]
  );
  const shownTotal = viewCols.reduce((n, c) => n + c.cards.length, 0);
  const toggleLabelFilter = (id) => setLabelFilter((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));

  // ---- dnd-kit ----
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } })
  );
  const colOf = (id) => (columns.some((c) => c.id === id) ? id : columns.find((c) => c.cards.some((k) => k.id === id))?.id);
  const findCard = (id) => { for (const c of columns) { const k = c.cards.find((x) => x.id === id); if (k) return k; } return null; };

  const onDragStart = ({ active }) => setActiveCard(findCard(active.id));
  function onDragOver({ active, over }) {
    if (!over) return;
    const from = colOf(active.id);
    const to = colOf(over.id);
    if (!from || !to || from === to) return;
    setCols((cols) => {
      const fromCol = cols.find((c) => c.id === from);
      const card = fromCol?.cards.find((k) => k.id === active.id);
      if (!card) return cols;
      const toCol = cols.find((c) => c.id === to);
      let idx = toCol.cards.findIndex((k) => k.id === over.id);
      if (idx < 0) idx = toCol.cards.length;
      return cols.map((c) => {
        if (c.id === from) return { ...c, cards: c.cards.filter((k) => k.id !== active.id) };
        if (c.id === to) { const nc = [...c.cards]; nc.splice(idx, 0, card); return { ...c, cards: nc }; }
        return c;
      });
    });
  }
  function onDragEnd({ active, over }) {
    setActiveCard(null);
    if (!over) return;
    const col = colOf(over.id);
    if (col && colOf(active.id) === col) {
      setCols((cols) => cols.map((c) => {
        if (c.id !== col) return c;
        const oldI = c.cards.findIndex((k) => k.id === active.id);
        const newI = c.cards.findIndex((k) => k.id === over.id);
        if (oldI < 0 || newI < 0 || oldI === newI) return c;
        return { ...c, cards: arrayMove(c.cards, oldI, newI) };
      }));
    }
  }

  const editCol = editing && columns.find((c) => c.id === editing.colId);
  const editCard = editCol && editCol.cards.find((c) => c.id === editing.cardId);

  const ctx = {
    state,
    setState,
    confirm,
    labelsOf,
    renameColumn,
    removeColumn,
    toggleDone,
    addCard,
    removeCard,
    updateCard,
    moveCard,
    copyCard,
    columns,
    addCheck,
    toggleCheck,
    renameCheck,
    removeCheck,
    openCard: (colId, cardId) => setEditing({ colId, cardId }),
    closeCard: () => setEditing(null),
  };

  const chip = "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition";

  return (
    // lista rola com a página; quadro e prancheta precisam de altura fixa pra rolar
    // (ou desenhar) por dentro — min-h-0 pra folha da prancheta poder encolher
    <div className={`flex flex-col ${isList ? "" : "h-[calc(100vh-8rem)] min-h-0"}`}>
      <section className="mb-3">
        <h1 className="font-headline-lg text-headline-lg text-primary flex items-center gap-2">
          Missões
          <MI name="verified" className="text-primary-container text-xl" fill />
        </h1>
        <p className="text-body-md text-on-surface-variant">
          {isCanvas
            ? `${canvasPageCount} página(s) de rascunho · desenhe o plano antes de virar cartão`
            : `${activeCards} cartão(ões) no quadro${filterOn ? ` · ${shownTotal} no filtro` : ""} · toque pra abrir, segure pra arrastar`}
        </p>
      </section>

      {isCanvas ? (
        <>
          <div className="mb-2 flex items-center justify-end">
            <ViewSwitch view={view} setView={setView} />
          </div>
          <Prancheta />
        </>
      ) : (
        <>
      {/* barra de controle: buscar, filtrar por etiqueta, formato, arquivo */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container px-2 py-1 focus-within:border-primary/50 transition">
          <MI name="search" className="text-outline text-base" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar no quadro"
            aria-label="Buscar cartão"
            className="w-40 bg-transparent text-[13px] text-on-surface placeholder:text-outline outline-none"
          />
          {query && (
            <button onClick={() => setQuery("")} aria-label="Limpar busca" className="text-outline hover:text-on-surface transition">
              <MI name="close" className="text-base" />
            </button>
          )}
        </div>

        {cat.length > 0 && (
          <div className="flex items-center gap-1 flex-wrap">
            {cat.map((l) => {
              const on = labelFilter.includes(l.id);
              return (
                <button
                  key={l.id}
                  onClick={() => toggleLabelFilter(l.id)}
                  aria-pressed={on}
                  title={`Filtrar por ${l.text || "etiqueta sem nome"}`}
                  className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                    on ? "border-transparent" : "border-outline-variant text-on-surface-variant hover:border-outline"
                  }`}
                  style={on ? { background: l.color, color: inkOn(l.color) } : undefined}
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: l.color }} />
                  {l.text || "—"}
                </button>
              );
            })}
            {labelFilter.length > 0 && (
              <button onClick={() => setLabelFilter([])} className="text-[12px] text-outline hover:text-on-surface transition px-1">
                Limpar
              </button>
            )}
          </div>
        )}

        <div className="ml-auto flex items-center gap-2">
          {doneOpen > 0 && !showArchived && (
            <button onClick={archiveDone} className={`${chip} border border-outline-variant text-on-surface-variant hover:bg-surface-container-high`}>
              <MI name="archive" className="text-base" /> Arquivar concluídos ({doneOpen})
            </button>
          )}
          {(archivedCount > 0 || showArchived) && (
            <button
              onClick={() => setShowArchived((v) => !v)}
              aria-pressed={showArchived}
              className={`${chip} border ${showArchived ? "border-primary text-primary bg-primary/10" : "border-outline-variant text-on-surface-variant hover:bg-surface-container-high"}`}
            >
              <MI name={showArchived ? "arrow_back" : "inventory_2"} className="text-base" />
              {showArchived ? "Voltar pro quadro" : `Arquivados (${archivedCount})`}
            </button>
          )}
          <ViewSwitch view={view} setView={setView} />
        </div>
      </div>

      {showArchived && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
          <MI name="inventory_2" className="text-primary text-lg" />
          <span className="text-[13px] text-on-surface">
            Vendo o arquivo. Abra um cartão e use <strong className="font-semibold">Desarquivar</strong> pra trazer de volta.
          </span>
        </div>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={() => setActiveCard(null)}>
        <div className={isList ? "flex flex-col gap-3 pb-4" : "flex gap-3 overflow-x-auto ff-scroll pb-4 flex-1 items-start"}>
          {viewCols.map((col) => (
            <Column key={col.id} col={col} totalCount={col.total} hiddenCount={col.hidden} canAdd={!showArchived} compact={isList} ctx={ctx} />
          ))}
          {!showArchived && <AddList onAdd={addColumn} compact={isList} />}
        </div>

        <DragOverlay>
          {activeCard ? (
            <div className={isList ? "opacity-95" : "w-[264px] rotate-2"}>
              {isList ? (
                <CardRow card={activeCard} labels={labelsOf(activeCard)} onToggleDone={() => {}} />
              ) : (
                <CardTile card={activeCard} labels={labelsOf(activeCard)} onToggleDone={() => {}} />
              )}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {editCard && <CardModal card={editCard} colId={editing.colId} colName={editCol.name} ctx={ctx} />}
        </>
      )}
    </div>
  );
}

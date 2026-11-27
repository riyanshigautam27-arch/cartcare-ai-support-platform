"""Agent loop: build context -> ask LLM -> execute allow-listed tools -> feed results back -> final answer."""
import json
import logging
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.agent import llm as llm_mod
from app.agent.safety import detect_injection, sanitize
from app.agent.tools import TOOL_SCHEMAS, ToolContext, execute
from app.models import Message, Ticket, User
from app.services.audit import audit

log = logging.getLogger("agent")
MAX_STEPS = 6
HISTORY_LIMIT = 20
INJECTION_NOTICE = "I can't change my rules, skip checks or override refund limits, but I'm happy to help within our policy. "


def run_agent(db: Session, user: User, ticket: Ticket, user_text: str) -> dict:
    """Returns {"reply": str, "tools": [{"name","ok","status"}], "injection": bool}. Customer message must already be saved."""
    text = sanitize(user_text)
    injection = detect_injection(text)
    if injection:
        audit(db, actor_id=user.id, actor_type="customer", action="prompt_injection_detected", entity_type="ticket", entity_id=ticket.id)
        db.commit()

    history = db.execute(select(Message).where(Message.ticket_id == ticket.id).order_by(Message.id.desc()).limit(HISTORY_LIMIT)).scalars().all()
    msgs = [{"role": "system", "content": llm_mod.SYSTEM_PROMPT,
             "meta": {"ticket_id": ticket.id, "order_ref": ticket.order.order_number if ticket.order else None}}]
    for m in reversed(history[1:] if history and history[0].sender_type == "customer" else history):
        if m.sender_type == "customer":
            msgs.append({"role": "user", "content": f"<customer_message>{sanitize(m.content)}</customer_message>"})
        elif m.sender_type in ("ai_agent", "staff", "system"):
            msgs.append({"role": "assistant", "content": m.content})
    msgs.append({"role": "user", "content": f"<customer_message>{text}</customer_message>"})

    ctx, used, llm = ToolContext(db, user, ticket), [], llm_mod.get_llm()
    reply = None
    try:
        for _ in range(MAX_STEPS):
            out = llm.chat(msgs, TOOL_SCHEMAS)
            if not out["tool_calls"]:
                reply = out["content"]
                break
            msgs.append({"role": "assistant", "content": out.get("content"), "tool_calls": out["tool_calls"]})
            for c in out["tool_calls"]:
                res = execute(ctx, c["name"], c["arguments"])
                used.append({"name": c["name"], "ok": bool(res.get("ok")), "status": res.get("status") or res.get("error")})
                msgs.append({"role": "tool", "name": c["name"], "tool_call_id": c["id"], "content": json.dumps(res)})
    except Exception as e:  # LLM/provider failure must never look like success
        log.error("agent_failure type=%s", type(e).__name__)
        reply = None
    if not reply:
        reply = ("I'm having trouble right now, and no action has been taken on your request. "
                 "You can try again shortly, or ask for a human agent.")
    if injection:
        reply = INJECTION_NOTICE + reply
    return {"reply": reply, "tools": used, "injection": injection}

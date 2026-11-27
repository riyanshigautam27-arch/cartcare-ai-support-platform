import logging
from sqlalchemy.orm import Session
from app.models import AuditLog

log = logging.getLogger("audit")


def audit(db: Session, *, actor_id, actor_type: str, action: str, entity_type: str, entity_id=None, details=None):
    """Adds an audit row to the CURRENT transaction (committed together with the business change).
    Structured log line carries ids only: no emails, secrets or message bodies."""
    db.add(AuditLog(actor_id=actor_id, actor_type=actor_type, action=action, entity_type=entity_type,
                    entity_id=entity_id, details=details))
    log.info("audit action=%s entity=%s:%s actor=%s:%s", action, entity_type, entity_id, actor_type, actor_id)

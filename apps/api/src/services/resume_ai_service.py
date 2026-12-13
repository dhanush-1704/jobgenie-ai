import logging

from sqlalchemy.orm import Session

from src.ai.extractor import ResumeExtractor
from src.ai.parser import ResumeParser
from src.crud.resume import clear_resume_parsed_data, update_resume_parsed_data
from src.models.resume import Resume

logger = logging.getLogger(__name__)


def parse_resume(db: Session, resume: Resume) -> Resume:
    """Extract resume text, parse it with the configured AI provider, and save the result."""
    extracted_text = ResumeExtractor.extract(resume.file_path)
    if not extracted_text or not extracted_text.strip():
        raise ValueError("Resume contains no readable text.")

    parsed_data = ResumeParser.parse(extracted_text.strip())
    return update_resume_parsed_data(db=db, resume=resume, parsed_data=parsed_data)


def reparse_resume(db: Session, resume: Resume) -> Resume:
    """Clear the previous parsed result and run extraction again."""
    clear_resume_parsed_data(db=db, resume=resume)
    return parse_resume(db=db, resume=resume)


def parse_resume_safe(db: Session, resume: Resume) -> Resume:
    """Keep the upload successful when AI parsing is unavailable; log the failure for operators."""
    try:
        return parse_resume(db=db, resume=resume)
    except Exception:
        logger.exception("Resume parsing failed for resume_id=%s", resume.id)
        return resume

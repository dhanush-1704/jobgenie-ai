import json
import re

from src.models.job import Job
from src.models.resume import Resume
from src.schemas.matching import ATSBreakdown, MatchingResponse, SkillGapResponse

_STOP_WORDS = {
    "the", "and", "for", "with", "you", "your", "are", "our", "will",
    "this", "that", "from", "have", "has", "who", "what", "when", "where",
    "how", "can", "all", "any", "not", "but", "their", "they", "them",
    "into", "about", "work", "working", "role", "team", "years", "year",
    "ability", "strong", "good", "excellent", "including", "such", "using",
}


def _normalize_skills(skills: list | None) -> set[str]:
    if not skills:
        return set()
    return {skill.strip().lower() for skill in skills if skill and skill.strip()}


def _calculate_skill_similarity(
    resume_skills: set[str],
    job_skills: set[str],
) -> tuple[int, list[str], list[str]]:
    if not job_skills:
        return 0, [], []
    matched = sorted(resume_skills & job_skills)
    missing = sorted(job_skills - resume_skills)
    score = int((len(matched) / len(job_skills)) * 100)
    return score, missing, matched


def _calculate_keyword_score(resume_text: str, job_description: str) -> int:
    """Estimate important-term coverage; this is a heuristic, not a commercial ATS score."""
    if not resume_text or not job_description:
        return 0
    resume_terms = {
        term for term in re.findall(r"[a-zA-Z][a-zA-Z0-9+#.]{2,}", resume_text.lower())
        if term not in _STOP_WORDS
    }
    job_terms = {
        term for term in re.findall(r"[a-zA-Z][a-zA-Z0-9+#.]{2,}", job_description.lower())
        if term not in _STOP_WORDS
    }
    if not job_terms:
        return 0
    return min(100, int(len(resume_terms & job_terms) / len(job_terms) * 100))


def _summary_score(summary: str) -> int:
    if not summary:
        return 20
    length = len(summary.split())
    if length >= 60:
        return 100
    if length >= 40:
        return 90
    if length >= 25:
        return 75
    if length >= 10:
        return 60
    return 40


def _experience_score(experience: list | None) -> int:
    if not experience:
        return 30
    count = len(experience)
    return 100 if count >= 5 else 90 if count == 4 else 80 if count == 3 else 70 if count == 2 else 55


def _education_score(education: list | None) -> int:
    return 100 if education else 40


def match_resume_to_job(resume: Resume, job: Job) -> MatchingResponse:
    """Compare structured resume data with a saved job; scores are heuristic guidance."""
    parsed = resume.parsed_data or {}
    resume_skills = _normalize_skills(parsed.get("skills", []))
    required_skills = _normalize_skills(job.required_skills)
    preferred_skills = _normalize_skills(job.preferred_skills)

    required_score, missing_skills, matched_skills = _calculate_skill_similarity(
        resume_skills, required_skills
    )
    preferred_score, _, preferred_matches = _calculate_skill_similarity(
        resume_skills, preferred_skills
    )

    summary = parsed.get("summary", "")
    resume_text = json.dumps(parsed, ensure_ascii=False)
    keyword_score = _calculate_keyword_score(resume_text, job.description or "")
    summary_score = _summary_score(summary)
    experience_score = _experience_score(parsed.get("experience", []))
    education_score = _education_score(parsed.get("education", []))

    overall_score = int(
        required_score * 0.40
        + preferred_score * 0.10
        + keyword_score * 0.15
        + summary_score * 0.15
        + experience_score * 0.10
        + education_score * 0.10
    )

    strengths = []
    if required_skills and required_score >= 80:
        strengths.append("Strong alignment with required skills.")
    if preferred_skills and preferred_score >= 60:
        strengths.append("Matches several preferred skills.")
    if keyword_score >= 70:
        strengths.append("Resume language aligns well with the job description.")

    weaknesses = []
    if not parsed:
        weaknesses.append("Resume details have not been extracted yet.")
    if required_score < 60:
        weaknesses.append("Several required skills are not yet visible in the resume.")
    if summary_score < 70:
        weaknesses.append("Professional summary could be more specific.")
    if experience_score < 70:
        weaknesses.append("Resume contains limited or unparsed work experience.")

    suggestions = []
    if not parsed:
        suggestions.append("Configure the Gemini API key or an accessible Ollama service to extract resume details.")
    if missing_skills:
        suggestions.append(f"Highlight these skills if you genuinely have them: {', '.join(missing_skills)}.")
    if summary_score < 70:
        suggestions.append("Tailor the professional summary to the target role.")
    if keyword_score < 70:
        suggestions.append("Use relevant job-description terminology naturally where it accurately describes your experience.")
    if experience_score < 70:
        suggestions.append("Add specific responsibilities, projects, and measurable outcomes.")
    if education_score < 100:
        suggestions.append("Complete the education section with relevant qualifications.")
    if not suggestions:
        suggestions.append("Review the matched skills and tailor the strongest evidence to this role.")

    return MatchingResponse(
        overall_score=overall_score,
        ats_breakdown=ATSBreakdown(
            required_skill_score=required_score,
            preferred_skill_score=preferred_score,
            keyword_score=keyword_score,
            summary_score=summary_score,
            experience_score=experience_score,
            education_score=education_score,
        ),
        skill_gap=SkillGapResponse(
            matched_skills=matched_skills,
            preferred_skill_matches=preferred_matches,
            missing_skills=missing_skills,
        ),
        strengths=strengths,
        weaknesses=weaknesses,
        suggestions=suggestions,
    )

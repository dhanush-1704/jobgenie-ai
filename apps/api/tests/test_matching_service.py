import unittest
from types import SimpleNamespace

from src.services.matching_service import match_resume_to_job


class ResumeMatchingTests(unittest.TestCase):
    def setUp(self):
        self.resume = SimpleNamespace(
            parsed_data={
                "name": "Taylor Example",
                "summary": "Data science graduate experienced with Python, SQL and analytics projects.",
                "skills": ["Python", "SQL"],
                "experience": [{"company": "Example Co"}],
                "education": [{"degree": "BSc"}],
            }
        )

    def test_required_and_preferred_skill_gaps_are_reported(self):
        job = SimpleNamespace(
            required_skills=["Python", "SQL", "AWS"],
            preferred_skills=["Docker"],
            description="Build analytics pipelines with Python, SQL, AWS and Docker.",
        )
        result = match_resume_to_job(self.resume, job)

        self.assertEqual(result.ats_breakdown.required_skill_score, 66)
        self.assertEqual(result.skill_gap.matched_skills, ["python", "sql"])
        self.assertEqual(result.skill_gap.missing_skills, ["aws"])
        self.assertGreaterEqual(result.overall_score, 0)
        self.assertLessEqual(result.overall_score, 100)

    def test_missing_job_skill_list_is_not_reported_as_full_match(self):
        job = SimpleNamespace(
            required_skills=[],
            preferred_skills=[],
            description="A role with no structured skill requirements.",
        )
        result = match_resume_to_job(self.resume, job)

        self.assertEqual(result.ats_breakdown.required_skill_score, 0)
        self.assertEqual(result.ats_breakdown.preferred_skill_score, 0)


if __name__ == "__main__":
    unittest.main()

import os
import io
import json
import logging
from typing import List
from fastapi import FastAPI, UploadFile, Form, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
import pypdf
from google import genai
from google.genai import types

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("backend")

app = FastAPI(
    title="AI Resume Analyser Backend",
    description="Backend service for parsing resumes and analyzing them against a job description using Gemini.",
    version="1.0.0"
)

# Enable CORS for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount static files
app.mount("/css", StaticFiles(directory="frontend/css"), name="css")
app.mount("/js", StaticFiles(directory="frontend/js"), name="js")

# Lazy initialization of the GenAI client to prevent startup failure when API key is missing
client = None

def get_genai_client() -> genai.Client:
    global client
    if client is None:
        api_key = os.getenv("GEMINI_API_KEY")
        if not api_key:
            raise HTTPException(
                status_code=500,
                detail="GEMINI_API_KEY environment variable is missing. Please set it to proceed."
            )
        try:
            client = genai.Client(api_key=api_key)
        except Exception as e:
            logger.error(f"Failed to initialize google-genai client: {e}")
            raise HTTPException(
                status_code=500,
                detail=f"Failed to initialize Gemini Client: {str(e)}"
            )
    return client

# Pydantic schema for structured output from Gemini
class ResumeAnalysis(BaseModel):
    match_percentage: int = Field(
        ..., 
        description="An integer match percentage from 0 to 100 representing how well the candidate fits the job requirements."
    )
    target_role: str = Field(
        ...,
        description="The targeted job role or title (e.g. 'Software Engineer', 'Data Analyst', 'Product Manager') extracted from the job description."
    )
    key_strengths: List[str] = Field(
        ..., 
        description="List of key strengths, experiences, and qualifications matching the job description."
    )
    missing_keywords: List[str] = Field(
        ..., 
        description="Important skills, technologies, keywords, or requirements from the job description that are missing from the resume."
    )
    improvement_suggestions: List[str] = Field(
        ..., 
        description="Actionable advice on how the candidate can modify their resume to better target this specific role."
    )

def extract_text_from_pdf(pdf_bytes: bytes) -> str:
    """Extracts raw text from a PDF file using pypdf."""
    try:
        pdf_file = io.BytesIO(pdf_bytes)
        reader = pypdf.PdfReader(pdf_file)
        text = ""
        for page in reader.pages:
            page_text = page.extract_text()
            if page_text:
                text += page_text + "\n"
        
        cleaned_text = text.strip()
        if not cleaned_text:
            raise ValueError("No text could be extracted from the PDF file.")
        return cleaned_text
    except Exception as e:
        logger.error(f"Error extracting PDF text: {e}")
        raise HTTPException(
            status_code=400,
            detail=f"Failed to process the PDF resume file: {str(e)}"
        )

@app.get("/")
async def root(request: Request):
    """Health check endpoint, or serves the frontend when accessed via browser."""
    accept = request.headers.get("accept", "")
    if "text/html" in accept:
        return FileResponse("frontend/index.html")
    return {"status": "Backend running successfully"}

@app.post("/api/analyze", response_model=ResumeAnalysis)
async def analyze_resume(
    file: UploadFile,
    job_description: str = Form(..., description="The target job description to match against.")
):
    """
    Accepts a PDF resume and a job description. 
    Extracts text from the PDF, performs Gemini structured analysis, and returns the analysis report.
    """
    # 1. Validate file format
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported.")
    
    # Read the file bytes
    try:
        file_bytes = await file.read()
    except Exception as e:
        logger.error(f"Error reading uploaded file: {e}")
        raise HTTPException(status_code=500, detail="Error reading the uploaded file.")
    
    # 2. Extract text from PDF
    resume_text = extract_text_from_pdf(file_bytes)
    
    # 3. Get GenAI client
    genai_client = get_genai_client()
    
    # 4. Define system prompt and prompt content
    system_instruction = (
        "You are an elite Applicant Tracking System (ATS) auditor and a seasoned technical recruiter. "
        "Your goal is to perform a rigorous analysis of the provided resume against the job description. "
        "Provide structured JSON output containing: match_percentage (0-100), key_strengths, "
        "missing_keywords, and improvement_suggestions."
    )
    
    prompt = f"""
    Please analyze the candidate's resume below against the target job description.
    
    Target Job Description:
    ---
    {job_description}
    ---
    
    Candidate's Resume Text:
    ---
    {resume_text}
    ---
    """
    
    # 5. Invoke Gemini with Structured Outputs
    models_to_try = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"]
    last_error = None
    response_text = None

    for model_name in models_to_try:
        try:
            logger.info(f"Attempting analysis with model {model_name}...")
            response = genai_client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=ResumeAnalysis,
                    system_instruction=system_instruction,
                    temperature=0.2, # Lower temperature for more analytical and consistent results
                )
            )
            if response.text:
                response_text = response.text
                logger.info(f"Successfully obtained response from model {model_name}.")
                break
        except Exception as e:
            logger.warning(f"Model {model_name} failed: {e}")
            last_error = e

    if not response_text:
        logger.error(f"All Gemini models failed. Last error: {last_error}")
        raise HTTPException(
            status_code=500,
            detail=f"AI analysis failed (all models exhausted): {str(last_error)}"
        )

    try:
        analysis_result = json.loads(response_text)
        return analysis_result
    except json.JSONDecodeError as jde:
        logger.error(f"Failed to parse Gemini output as JSON: {jde}. Raw response: {response_text}")
        raise HTTPException(
            status_code=500,
            detail="Error formatting the analysis report. Please try again."
        )

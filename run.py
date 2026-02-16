"""
Entrypoint for Streamlit Cloud deployment.
Run locally with: streamlit run run.py
"""
import subprocess
import sys
import os

# This file exists so you can point Streamlit Cloud to run.py at the repo root.
# It simply delegates to app/app.py.
os.chdir(os.path.join(os.path.dirname(__file__), "app"))
sys.path.insert(0, os.getcwd())
exec(open("app.py").read())

import os
import uvicorn
from .config import settings

if __name__=='__main__':
    uvicorn.run('backend.main:app',host='127.0.0.1',port=int(os.getenv('COURT_ATLAS_PORT','8000')))

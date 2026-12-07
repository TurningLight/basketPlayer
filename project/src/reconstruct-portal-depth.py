"""Non-generative relative-depth reconstruction of the visible photograph surface."""
from pathlib import Path
import argparse
import hashlib,json,time
import numpy as np
import torch
from PIL import Image,ImageFilter
from transformers import AutoImageProcessor,AutoModelForDepthEstimation

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--source',type=Path,required=True)
parser.add_argument('--model-dir',type=Path,required=True)
parser.add_argument('--output',type=Path,default=Path(__file__).resolve().parents[1]/'assets'/'portal')
args=parser.parse_args()
source,model_dir,output=args.source,args.model_dir,args.output
output.mkdir(parents=True,exist_ok=True)
image=Image.open(source).convert('RGB')
# Original photographic pixels only; downsampling, never synthetic super-resolution.
image.resize((4096,2731),Image.Resampling.LANCZOS).save(output/'thunder-2025-team-4k.jpg',quality=94,subsampling=0,optimize=True)
image.resize((1920,1280),Image.Resampling.LANCZOS).save(output/'thunder-2025-team-mobile.jpg',quality=91,subsampling=0,optimize=True)
processor=AutoImageProcessor.from_pretrained(model_dir,local_files_only=True)
model=AutoModelForDepthEstimation.from_pretrained(model_dir,local_files_only=True,use_safetensors=True).eval()
torch.set_num_threads(4)
# Use a small, deterministic local inference; only geometry is estimated.
inputs=processor(images=image,return_tensors='pt')
t0=time.monotonic()
with torch.inference_mode():pred=model(**inputs).predicted_depth[0]
relative=pred.numpy().astype(np.float32)
lo,hi=np.percentile(relative,[2,98]);relative=np.clip((relative-lo)/(hi-lo),0,1)
depth=Image.fromarray(np.uint8(relative*255)).resize((768,512),Image.Resampling.BICUBIC).filter(ImageFilter.GaussianBlur(.8))
depth.save(output/'thunder-2025-team-depth.png')
# Boundaries are sampled from this map onto ~100k vertices at runtime.
meta={'model':'depth-anything/Depth-Anything-V2-Small-hf','modelRevision':'5426e4f0f36572d16453bbda7a8389317b1bef99','modelPage':'https://huggingface.co/depth-anything/Depth-Anything-V2-Small-hf','modelLicense':'Apache-2.0','type':'monocular relative inverse-depth estimate, white near','sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'sourceDimensions':list(image.size),'depthDimensions':[768,512],'inferenceSeconds':round(time.monotonic()-t0,2),'normalizationPercentiles':[float(lo),float(hi)],'textureProcessing':'Photographic colour unchanged; downsampling only. No generated people, faces, hidden surfaces, or inpainting.','limitations':'Estimated 2.5D front surface, not metric geometry, photogrammetry, a 360 capture, or a complete rigged model. Camera travel must stay bounded to avoid stretching at occlusions.'}
(output/'thunder-2025-team-depth.png.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(meta,ensure_ascii=False))

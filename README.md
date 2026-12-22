# Pavi Tamil

A free static GitHub Pages interface for reviewing Tamil and Tanglish transcripts and editing SRT captions. No API keys belong in the website. Audio/video preview and caption edits stay in the page. For speech recognition, open the included Colab notebook and authenticate privately with Hugging Face.

## Publish
Put these files at the root of a public GitHub repository. In Settings → Pages choose Deploy from a branch, main, / (root). Do not upload Hugging Face tokens, recordings or transcripts to the public repository.

## Transcribe
Download the notebook, upload it to Colab, accept access terms for ARTPARK-IISc/SraVaani-1.0, create a read-only HF_TOKEN in Colab Secrets, and run the cells. Unzip the results and import SRT, TXT or JSON into the editor. Use explicitly named tamil.txt and tanglish.txt for text imports. Review recognition mistakes before publication. Colab model execution and authentication have not been tested end-to-end. Free compute is temporary and limited.

Original pipeline: https://github.com/namitha393/tamil-transcribe. Model: https://huggingface.co/ARTPARK-IISc/SraVaani-1.0. This original interface and notebook wrapper do not include model weights or source copies.

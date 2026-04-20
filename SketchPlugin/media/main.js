const vscode = acquireVsCodeApi();

let currentInputType = 'text';
let results = [];
let uploadedImageBase64 = '';
let isGenerating = false;

const tabs = document.querySelectorAll('.tab');
const tabContents = document.querySelectorAll('.tab-content');

tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    tabs.forEach(t => t.classList.remove('active'));
    tabContents.forEach(content => content.classList.remove('active'));

    tab.classList.add('active');
    const tabId = tab.getAttribute('data-tab');
    document.getElementById(tabId).classList.add('active');

    currentInputType = tabId;
  });
});

// 处理图片上传
document.getElementById('upload-input').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (file) {
    const reader = new FileReader();
    reader.onload = (event) => {
      uploadedImageBase64 = event.target.result;
      vscode.postMessage({
        type: 'uploadImage',
        payload: { base64: uploadedImageBase64, fileName: file.name }
      });
    };
    reader.readAsDataURL(file);
  }
});

function getInputContent() {
  switch (currentInputType) {
    case 'text':
      return document.getElementById('text-input').value;
    case 'url':
      return document.getElementById('url-input').value;
    case 'image':
      return document.getElementById('image-input').value;
    case 'upload':
      return uploadedImageBase64;
    default:
      return '';
  }
}

function getSettings() {
  return {
    gridSize: document.getElementById('grid-size').value,
    style: document.getElementById('style-input').value,
    iterations: document.getElementById('iterations-input').value,
    quality: document.getElementById('quality-input').value,
    speed: document.getElementById('speed-input').value
  };
}

function setGeneratingState(generating) {
  isGenerating = generating;
  const generateBtn = document.getElementById('generate');
  if (generating) {
    generateBtn.disabled = true;
    generateBtn.textContent = 'Generating...';
  } else {
    generateBtn.disabled = false;
    generateBtn.textContent = 'Generate';
  }
}

document.getElementById('generate').addEventListener('click', () => {
  if (isGenerating) return;
  
  const content = getInputContent();
  if (!content || content.trim() === '') {
    vscode.postMessage({
      type: 'showError',
      payload: { message: 'Please enter some content or upload an image' }
    });
    return;
  }

  const payload = {
    inputType: currentInputType,
    content: content,
    ...getSettings()
  };

  vscode.postMessage({
    type: 'generate',
    payload: payload
  });
});

document.getElementById('regenerate').addEventListener('click', () => {
  vscode.postMessage({ type: 'regenerate' });
});

document.getElementById('iterate').addEventListener('click', () => {
  vscode.postMessage({ type: 'iterate' });
});

window.addEventListener('message', event => {
  const message = event.data;

  switch (message.type) {
    case 'results':
      results = message.payload || [];
      displayResults(results);
      setGeneratingState(false);
      break;
    case 'generating':
      setGeneratingState(true);
      break;
    case 'error':
      setGeneratingState(false);
      alert('Error: ' + message.payload.message);
      break;
    case 'info':
      alert('Info: ' + message.payload.message);
      break;
    case 'setEditorText':
      document.getElementById('text-input').value = message.payload.text;
      break;
  }
});

function displayResults(sketches) {
  const resultsGrid = document.getElementById('results');
  resultsGrid.innerHTML = '';

  if (sketches.length === 0) {
    resultsGrid.innerHTML = '<p>No results yet. Generate some sketches!</p>';
    return;
  }

  sketches.forEach(sketch => {
    const resultItem = document.createElement('div');
    resultItem.className = 'result-item';
    resultItem.setAttribute('data-id', sketch.id);

    const img = document.createElement('img');
    img.src = sketch.image;
    img.alt = 'Sketch';

    const actions = document.createElement('div');
    actions.className = 'result-actions';

    const selectBtn = document.createElement('button');
    selectBtn.textContent = 'Select';
    selectBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      vscode.postMessage({
        type: 'select',
        payload: { id: sketch.id }
      });
    });

    const downloadBtn = document.createElement('button');
    downloadBtn.textContent = 'Download';
    downloadBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const link = document.createElement('a');
      link.href = sketch.image;
      link.download = `sketch-${sketch.id}.png`;
      link.click();
    });

    const copyBtn = document.createElement('button');
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      vscode.postMessage({
        type: 'select',
        payload: { id: sketch.id }
      });
      vscode.postMessage({ type: 'copy' });
    });

    const insertBtn = document.createElement('button');
    insertBtn.textContent = 'Insert';
    insertBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      vscode.postMessage({
        type: 'select',
        payload: { id: sketch.id }
      });
      vscode.postMessage({ type: 'insert' });
    });

    actions.appendChild(selectBtn);
    actions.appendChild(downloadBtn);
    actions.appendChild(copyBtn);
    actions.appendChild(insertBtn);

    resultItem.appendChild(img);
    resultItem.appendChild(actions);

    resultItem.addEventListener('click', () => {
      vscode.postMessage({
        type: 'select',
        payload: { id: sketch.id }
      });
    });

    resultsGrid.appendChild(resultItem);
  });
}

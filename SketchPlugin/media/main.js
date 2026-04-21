const vscode = acquireVsCodeApi();

let currentInputType = 'text';
let results = [];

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

function getInputContent() {
  switch (currentInputType) {
    case 'text':
      return document.getElementById('text-input').value;
    case 'url':
      return document.getElementById('url-input').value;
    case 'image':
      return document.getElementById('image-input').value;
    case 'upload':
      const fileInput = document.getElementById('upload-input');
      if (fileInput.files.length > 0) {
        return fileInput.files[0].name;
      }
      return '';
    default:
      return '';
  }
}

// 风格模板选择
const styleTemplate = document.getElementById('style-template');
if (styleTemplate) {
  styleTemplate.addEventListener('change', function() {
    const selectedTemplate = this.value;
    const styleInput = document.getElementById('style-input');
    
    const styleTemplates = {
      'realistic': 'realistic, detailed, high quality',
      'cartoon': 'cartoon, animated, colorful',
      'sketch': 'sketch, hand-drawn, pencil',
      'anime': 'anime, manga, Japanese style',
      'pixel-art': 'pixel art, 8-bit, retro',
      'watercolor': 'watercolor, soft, flowing',
      'oil-painting': 'oil painting, classic, textured',
      'minimalist': 'minimalist, simple, clean'
    };
    
    if (selectedTemplate && styleTemplates[selectedTemplate]) {
      styleInput.value = styleTemplates[selectedTemplate];
    }
  });
}

function getSettings() {
  return {
    gridSize: document.getElementById('grid-size').value,
    style: document.getElementById('style-input').value,
    styleStrength: document.getElementById('style-strength').value || 0.7,
    iterations: document.getElementById('iterations-input').value,
    quality: document.getElementById('quality-input').value,
    speed: document.getElementById('speed-input').value
  };
}

document.getElementById('generate').addEventListener('click', () => {
  const payload = {
    inputType: currentInputType,
    content: getInputContent(),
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

document.getElementById('batch-export').addEventListener('click', () => {
  vscode.postMessage({ type: 'batch-export' });
});

// 视图切换
const viewTabs = document.querySelectorAll('.view-tab');
viewTabs.forEach(tab => {
  tab.addEventListener('click', () => {
    const view = tab.getAttribute('data-view');
    vscode.postMessage({
      type: 'switch-view',
      payload: { view }
    });
  });
});

// 历史记录搜索
const historySearch = document.getElementById('history-search');
if (historySearch) {
  historySearch.addEventListener('input', debounce((e) => {
    const query = e.target.value;
    vscode.postMessage({
      type: 'search-history',
      payload: { query }
    });
  }, 300));
}

// 历史记录按钮
const clearHistoryBtn = document.getElementById('clear-history');
if (clearHistoryBtn) {
  clearHistoryBtn.addEventListener('click', () => {
    if (confirm('Are you sure you want to clear all history?')) {
      vscode.postMessage({ type: 'clear-history' });
    }
  });
}

const refreshHistoryBtn = document.getElementById('refresh-history');
if (refreshHistoryBtn) {
  refreshHistoryBtn.addEventListener('click', () => {
    vscode.postMessage({ type: 'load-history' });
  });
}

// 模型管理按钮
const refreshModelsBtn = document.getElementById('refresh-models');
if (refreshModelsBtn) {
  refreshModelsBtn.addEventListener('click', () => {
    vscode.postMessage({ type: 'load-models' });
  });
}

const addModelBtn = document.getElementById('add-model');
if (addModelBtn) {
  addModelBtn.addEventListener('click', () => {
    vscode.postMessage({ type: 'add-model' });
  });
}

const downloadModelBtn = document.getElementById('download-model');
if (downloadModelBtn) {
  downloadModelBtn.addEventListener('click', () => {
    vscode.postMessage({ type: 'download-model' });
  });
}

window.addEventListener('message', event => {
  const message = event.data;

  if (message.type === 'results') {
    results = message.payload || [];
    displayResults(results);
  } else if (message.type === 'progress') {
    updateProgress(message.payload.progress, message.payload.message);
  } else if (message.type === 'history-loaded') {
    displayHistory(message.payload);
  } else if (message.type === 'history-search-results') {
    displayHistory(message.payload);
  } else if (message.type === 'history-filter-results') {
    displayHistory(message.payload);
  } else if (message.type === 'history-item-deleted') {
    document.querySelector(`[data-history-id="${message.payload.id}"]`)?.remove();
  } else if (message.type === 'favorite-updated') {
    const item = document.querySelector(`[data-history-id="${message.payload.id}"]`);
    if (item) {
      const favoriteBtn = item.querySelector('.favorite-btn');
      if (favoriteBtn) {
        if (message.payload.isFavorite) {
          favoriteBtn.classList.add('favorited');
          favoriteBtn.textContent = '★ Favorite';
        } else {
          favoriteBtn.classList.remove('favorited');
          favoriteBtn.textContent = '☆ Favorite';
        }
      }
    }
  } else if (message.type === 'history-cleared') {
      displayHistory([]);
    } else if (message.type === 'models-loaded') {
      displayModels(message.payload);
    } else if (message.type === 'model-toggled') {
      const item = document.querySelector(`[data-model-id="${message.payload.id}"]`);
      if (item) {
        const statusElement = item.querySelector('.model-item-status');
        if (statusElement) {
          if (statusElement.classList.contains('model-status-active')) {
            statusElement.classList.remove('model-status-active');
            statusElement.classList.add('model-status-inactive');
            statusElement.textContent = 'Inactive';
          } else {
            statusElement.classList.remove('model-status-inactive');
            statusElement.classList.add('model-status-active');
            statusElement.textContent = 'Active';
          }
        }
      }
    } else if (message.type === 'model-deleted') {
      document.querySelector(`[data-model-id="${message.payload.id}"]`)?.remove();
    }
  });

  function displayModels(models) {
    const modelsList = document.getElementById('models-list');
    if (!modelsList) return;

    if (models.length === 0) {
      modelsList.innerHTML = '<p>No models found.</p>';
      return;
    }

    modelsList.innerHTML = '';

    models.forEach(model => {
      const modelItem = document.createElement('div');
      modelItem.className = 'model-item';
      modelItem.setAttribute('data-model-id', model.id);

      const header = document.createElement('div');
      header.className = 'model-item-header';

      const info = document.createElement('div');
      info.className = 'model-item-info';

      const name = document.createElement('div');
      name.className = 'model-item-name';
      name.textContent = model.name;

      const type = document.createElement('div');
      type.className = 'model-item-type';
      type.textContent = `Type: ${model.type}`;

      const status = document.createElement('div');
      status.className = `model-item-status ${model.enabled ? 'model-status-active' : 'model-status-inactive'}`;
      status.textContent = model.enabled ? 'Active' : 'Inactive';

      info.appendChild(name);
      info.appendChild(type);
      info.appendChild(status);

      const actions = document.createElement('div');
      actions.className = 'model-item-actions';

      const toggleBtn = document.createElement('button');
      toggleBtn.textContent = model.enabled ? 'Disable' : 'Enable';
      toggleBtn.addEventListener('click', () => {
        vscode.postMessage({
          type: 'toggle-model',
          payload: { id: model.id }
        });
      });

      const deleteBtn = document.createElement('button');
      deleteBtn.textContent = 'Delete';
      deleteBtn.addEventListener('click', () => {
        if (confirm('Are you sure you want to delete this model?')) {
          vscode.postMessage({
            type: 'delete-model',
            payload: { id: model.id }
          });
        }
      });

      actions.appendChild(toggleBtn);
      actions.appendChild(deleteBtn);

      header.appendChild(info);
      header.appendChild(actions);

      modelItem.appendChild(header);
      modelsList.appendChild(modelItem);
    });
  }

function displayHistory(historyItems) {
  const historyList = document.getElementById('history-list');
  if (!historyList) return;

  if (historyItems.length === 0) {
    historyList.innerHTML = '<p>No history items found.</p>';
    return;
  }

  historyList.innerHTML = '';

  // 使用文档片段减少 DOM 操作
  const fragment = document.createDocumentFragment();
  
  historyItems.forEach(item => {
    const historyItem = document.createElement('div');
    historyItem.className = 'history-item';
    historyItem.setAttribute('data-history-id', item.id);

    const header = document.createElement('div');
    header.className = 'history-item-header';

    const info = document.createElement('div');
    info.className = 'history-item-info';
    const date = new Date(item.timestamp).toLocaleString();
    const model = item.sketch.metadata.modelUsed;
    info.innerHTML = `
      <div>Model: ${model}</div>
      <div>Date: ${date}</div>
      <div>Input: ${item.sketch.metadata.input.content.substring(0, 50)}${item.sketch.metadata.input.content.length > 50 ? '...' : ''}</div>
    `;

    const actions = document.createElement('div');
    actions.className = 'history-item-actions';

    const favoriteBtn = document.createElement('button');
    favoriteBtn.className = `favorite-btn ${item.isFavorite ? 'favorited' : ''}`;
    favoriteBtn.textContent = item.isFavorite ? '★ Favorite' : '☆ Favorite';
    favoriteBtn.addEventListener('click', () => {
      vscode.postMessage({
        type: 'toggle-favorite',
        payload: { id: item.id }
      });
    });

    const deleteBtn = document.createElement('button');
    deleteBtn.textContent = 'Delete';
    deleteBtn.addEventListener('click', () => {
      if (confirm('Are you sure you want to delete this history item?')) {
        vscode.postMessage({
          type: 'delete-history',
          payload: { id: item.id }
        });
      }
    });

    const viewBtn = document.createElement('button');
    viewBtn.textContent = 'View';
    viewBtn.addEventListener('click', () => {
      // 这里可以实现查看详细信息的功能
      alert('Viewing history item: ' + item.id);
    });

    actions.appendChild(favoriteBtn);
    actions.appendChild(viewBtn);
    actions.appendChild(deleteBtn);

    header.appendChild(info);
    header.appendChild(actions);

    const imageContainer = document.createElement('div');
    imageContainer.style.marginTop = '10px';
    
    const img = document.createElement('img');
    // 图片懒加载
    img.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"%3E%3Crect width="100" height="100" fill="%23f0f0f0"/%3E%3Ctext x="50%" y="50%" font-size="12" text-anchor="middle" dy=".3em" fill="%23666"%3ELoading...%3C/text%3E%3C/svg%3E';
    img.dataset.src = item.sketch.image;
    img.alt = 'Sketch';
    img.style.width = '100px';
    img.style.height = '100px';
    img.style.objectFit = 'cover';
    img.style.borderRadius = '4px';
    img.classList.add('lazy-load');

    imageContainer.appendChild(img);

    historyItem.appendChild(header);
    historyItem.appendChild(imageContainer);

    fragment.appendChild(historyItem);
  });

  historyList.innerHTML = '';
  historyList.appendChild(fragment);

  // 触发懒加载
  lazyLoadImages();
}

// 防抖函数
function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

// 图片懒加载
function lazyLoadImages() {
  const lazyImages = document.querySelectorAll('.lazy-load');
  const imageObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const img = entry.target;
        img.src = img.dataset.src;
        img.classList.remove('lazy-load');
        observer.unobserve(img);
      }
    });
  });

  lazyImages.forEach(img => {
    imageObserver.observe(img);
  });
}

// 虚拟滚动（用于长列表）
function enableVirtualScroll(container, items, renderItem, itemHeight = 150) {
  const containerHeight = container.offsetHeight;
  const totalItems = items.length;
  const totalHeight = totalItems * itemHeight;
  
  // 创建占位元素
  const placeholder = document.createElement('div');
  placeholder.style.height = `${totalHeight}px`;
  container.appendChild(placeholder);
  
  // 可见区域的项目数量
  const visibleCount = Math.ceil(containerHeight / itemHeight) + 2;
  
  let startIndex = 0;
  let endIndex = Math.min(visibleCount, totalItems);
  
  // 渲染可见项目
  function renderVisibleItems() {
    // 清除现有项目
    const existingItems = container.querySelectorAll('.virtual-item');
    existingItems.forEach(item => item.remove());
    
    // 渲染可见项目
    for (let i = startIndex; i < endIndex; i++) {
      const item = renderItem(items[i]);
      item.classList.add('virtual-item');
      item.style.position = 'absolute';
      item.style.top = `${i * itemHeight}px`;
      item.style.height = `${itemHeight}px`;
      item.style.width = '100%';
      container.appendChild(item);
    }
  }
  
  // 滚动事件处理
  container.addEventListener('scroll', () => {
    const scrollTop = container.scrollTop;
    const newStartIndex = Math.floor(scrollTop / itemHeight);
    const newEndIndex = Math.min(newStartIndex + visibleCount, totalItems);
    
    if (newStartIndex !== startIndex || newEndIndex !== endIndex) {
      startIndex = newStartIndex;
      endIndex = newEndIndex;
      renderVisibleItems();
    }
  });
  
  // 初始渲染
  renderVisibleItems();
}

// 优化 DOM 操作
function createElement(tag, options = {}) {
  const element = document.createElement(tag);
  
  if (options.className) {
    element.className = options.className;
  }
  
  if (options.innerHTML) {
    element.innerHTML = options.innerHTML;
  }
  
  if (options.style) {
    Object.assign(element.style, options.style);
  }
  
  if (options.attributes) {
    Object.entries(options.attributes).forEach(([key, value]) => {
      element.setAttribute(key, value);
    });
  }
  
  if (options.onClick) {
    element.addEventListener('click', options.onClick);
  }
  
  return element;
}

function updateProgress(progress, message) {
  const progressSection = document.getElementById('progress-section');
  const progressFill = document.getElementById('progress-fill');
  const progressMessage = document.getElementById('progress-message');
  
  if (progress === 0 && message === '') {
    progressSection.style.display = 'none';
  } else {
    progressSection.style.display = 'block';
    progressFill.style.width = `${progress}%`;
    progressMessage.textContent = message;
  }
}

function displayResults(sketches) {
  const resultsGrid = document.getElementById('results');
  resultsGrid.innerHTML = '';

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
    selectBtn.addEventListener('click', () => {
      vscode.postMessage({
        type: 'select',
        payload: { id: sketch.id }
      });
    });

    const downloadBtn = document.createElement('button');
    downloadBtn.textContent = 'Download';
    downloadBtn.addEventListener('click', () => {
      const link = document.createElement('a');
      link.href = sketch.image;
      link.download = `sketch-${sketch.id}.png`;
      link.click();
    });

    const copyBtn = document.createElement('button');
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', () => {
      vscode.postMessage({ type: 'copy' });
    });

    actions.appendChild(selectBtn);
    actions.appendChild(downloadBtn);
    actions.appendChild(copyBtn);

    resultItem.appendChild(img);
    resultItem.appendChild(actions);

    resultItem.addEventListener('click', (e) => {
      if (e.target.tagName !== 'BUTTON') {
        vscode.postMessage({
          type: 'select',
          payload: { id: sketch.id }
        });
      }
    });

    resultsGrid.appendChild(resultItem);
  });
}

function addMockResults() {
  const resultsGrid = document.getElementById('results');
  resultsGrid.innerHTML = '';

  for (let i = 1; i <= 4; i++) {
    const resultItem = document.createElement('div');
    resultItem.className = 'result-item';

    const img = document.createElement('img');
    img.src = `https://via.placeholder.com/150?text=Sketch+${i}`;
    img.alt = `Sketch ${i}`;

    const actions = document.createElement('div');
    actions.className = 'result-actions';

    const downloadBtn = document.createElement('button');
    downloadBtn.textContent = 'Download';
    downloadBtn.addEventListener('click', () => {
      vscode.postMessage({ type: 'download' });
    });

    const copyBtn = document.createElement('button');
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', () => {
      vscode.postMessage({ type: 'copy' });
    });

    const insertBtn = document.createElement('button');
    insertBtn.textContent = 'Insert';
    insertBtn.addEventListener('click', () => {
      vscode.postMessage({ type: 'insert' });
    });

    actions.appendChild(downloadBtn);
    actions.appendChild(copyBtn);
    actions.appendChild(insertBtn);

    resultItem.appendChild(img);
    resultItem.appendChild(actions);

    resultsGrid.appendChild(resultItem);
  }
}

// 创建悬浮按钮并添加到页面
const btn = document.createElement('div');
btn.id = 'smart-fill-btn';
btn.innerText = '⚡'; // 这里可以用 img 标签代替
btn.title = '点击填充相似输入框';
document.body.appendChild(btn);

let currentInput = null; // 记录当前选中的输入框
let selectedText = '';   // 记录选中的文本

// 1. 监听鼠标抬起事件 (判断是否选中了文本)
document.addEventListener('mouseup', (e) => {
    const target = e.target;
    
    // 检查目标是否是 input 框 (排除 checkbox/radio)
    if (target.tagName === 'INPUT' && 
        (target.type === 'text' || target.type === 'number' || target.type === 'email' || target.type === 'password')) {
        
        const selection = window.getSelection().toString();
        
        // 如果有选中文本，或者光标在输入框内（根据你的需求，也可以是选中了内容才触发）
        // 这里设定为：只要Input里有值且获得了焦点，稍微选中一点内容或点击了Input，我们都可以尝试显示
        // 为简化逻辑：这里要求必须有选中文本，或者用户特意双击了
        
        if (selection && selection.length > 0) {
            currentInput = target;
            selectedText = selection;
            showButton(target);
            return;
        }
    }
    
    // 如果点击的不是按钮本身，则隐藏按钮
    if (e.target.id !== 'smart-fill-btn') {
        hideButton();
    }
});

// 2. 显示按钮逻辑
function showButton(inputElement) {
    const rect = inputElement.getBoundingClientRect();
    // 计算位置：显示在输入框的右侧或上方
    const top = rect.top + window.scrollY - 15; 
    const left = rect.right + window.scrollX - 10;

    btn.style.top = `${top}px`;
    btn.style.left = `${left}px`;
    btn.style.display = 'block';
}

function hideButton() {
    btn.style.display = 'none';
}

// 3. 点击按钮，执行填充逻辑
btn.addEventListener('click', (e) => {
    e.stopPropagation(); // 防止事件冒泡导致按钮立刻消失
    if (!currentInput) return;

    hideButton();
    openFillSelection(currentInput, selectedText);
});

// 4. 寻找相似元素并填充的核心算法
function fillSimilarInputs(sourceInput, textToFill) {
    // 策略：寻找具有相同 Class Name 的 Input
    // 这是一个比较通用的启发式算法，因为在表格或表单中，同类 Input 通常拥有相同的样式类
    const className = sourceInput.className;
    const inputType = sourceInput.type;
    
    let selector = `input[type="${inputType}"]`;
    
    // 如果有 class，加上 class 限制；如果没有 class，则可能太宽泛，我们可以限制在同一个 table 或 form 下
    if (className) {
        // 处理多个 class 的情况，将空格替换为 .
        const classSelector = className.split(/\s+/).filter(c => c).map(c => '.' + c).join('');
        selector += classSelector;
    }

    const allInputs = document.querySelectorAll(selector);
    let count = 0;

    allInputs.forEach(input => {
        // 排除自己
        if (input === sourceInput) return;
        
        // 排除隐藏的元素
        if (input.offsetParent === null) return;

        // 执行填充
        setNativeValue(input, textToFill);
        count++;
    });

    showToast(`成功填充了 ${count} 个输入框！`);
}

// 5. 兼容性处理：触发 React/Vue/Angular 的数据绑定
// 直接修改 input.value 在现代前端框架中往往无效，需要模拟原生事件
function setNativeValue(element, value) {
    const lastValue = element.value;
    element.value = value;
    
    // 核心：手动触发 input 和 change 事件
    const eventInput = new Event('input', { bubbles: true });
    const eventChange = new Event('change', { bubbles: true });
    
    // React 15/16+ 的特殊处理 (黑科技)
    // React 会重写 value setter，我们需要调用原本的 setter
    const tracker = element._valueTracker;
    if (tracker) {
        tracker.setValue(lastValue);
    }
    
    element.dispatchEvent(eventInput);
    element.dispatchEvent(eventChange);
}

// 简单的提示框
function showToast(msg) {
    const toast = document.createElement('div');
    toast.className = 'smart-fill-toast';
    toast.innerText = msg;
    document.body.appendChild(toast);
    setTimeout(() => {
        toast.remove();
    }, 2000);
}

function findSimilarInputs(sourceInput) {
    const inputType = sourceInput.type;
    const className = sourceInput.className;
    const visible = (el) => el !== sourceInput && el.offsetParent !== null;
    const td = sourceInput.closest('td');
    const tr = sourceInput.closest('tr');
    if (tr && td) {
        const cells = Array.from(tr.children).filter(el => el.tagName === 'TD' || el.tagName === 'TH');
        const tdIndex = cells.indexOf(td);
        let rowContainer = tr.parentElement;
        let rows = [];
        if (rowContainer && rowContainer.tagName === 'TBODY') {
            rows = Array.from(rowContainer.children).filter(el => el.tagName === 'TR');
        } else if (rowContainer && rowContainer.tagName === 'TABLE') {
            rows = Array.from(rowContainer.querySelectorAll('tr'));
        } else if (rowContainer) {
            rows = Array.from(rowContainer.children).filter(el => el.tagName === 'TR');
        }
        const result = [];
        rows.forEach(r => {
            if (r === tr) return;
            const cells2 = Array.from(r.children).filter(el => el.tagName === 'TD' || el.tagName === 'TH');
            const cell = cells2[tdIndex];
            if (!cell) return;
            let sel = `input[type="${inputType}"]`;
            if (className) {
                const cs = className.split(/\s+/).filter(Boolean).map(c => '.' + c).join('');
                sel += cs;
            }
            let cand = cell.querySelector(sel);
            if (!cand) cand = cell.querySelector(`input[type="${inputType}"]`);
            if (cand && visible(cand)) result.push(cand);
        });
        if (result.length) return result;
    }
    const container = findRepeatedRowContainer(sourceInput);
    if (container) {
        const rows = Array.from(container.children);
        const sourceRow = rows.find(r => r.contains(sourceInput));
        const result = [];
        rows.forEach(r => {
            if (r === sourceRow) return;
            let sel = `input[type="${inputType}"]`;
            if (className) {
                const cs = className.split(/\s+/).filter(Boolean).map(c => '.' + c).join('');
                sel += cs;
            }
            let cand = r.querySelector(sel);
            if (!cand) cand = r.querySelector(`input[type="${inputType}"]`);
            if (cand && visible(cand)) result.push(cand);
        });
        if (result.length) return result;
    }
    const form = sourceInput.closest('form');
    let scope = document;
    if (form) scope = form;
    let sel = `input[type="${inputType}"]`;
    if (className) {
        const cs = className.split(/\s+/).filter(Boolean).map(c => '.' + c).join('');
        sel += cs;
    }
    const nodes = Array.from(scope.querySelectorAll(sel));
    return nodes.filter(n => visible(n));
}

function findRepeatedRowContainer(el) {
    let node = el.parentElement;
    while (node) {
        const children = Array.from(node.children);
        if (children.length >= 2) {
            const counts = {};
            children.forEach(ch => {
                const key = ch.tagName + '|' + ((ch.className || '').toString().split(/\s+/).filter(Boolean)[0] || '');
                counts[key] = (counts[key] || 0) + 1;
            });
            const max = Math.max(...Object.values(counts));
            if (max >= 2) return node;
        }
        node = node.parentElement;
    }
    return null;
}

function openFillSelection(sourceInput, textToFill) {
    const matches = findSimilarInputs(sourceInput);
    if (!matches.length) {
        showToast('未找到相似输入框');
        return;
    }
    const overlay = document.createElement('div');
    overlay.className = 'smart-fill-overlay';
    const panel = document.createElement('div');
    panel.className = 'smart-fill-panel';
    const title = document.createElement('div');
    title.className = 'smart-fill-title';
    title.innerText = '选择要填充的输入框';
    const confirm = document.createElement('button');
    confirm.className = 'smart-fill-confirm';
    confirm.innerText = '填充';
    const cancel = document.createElement('button');
    cancel.className = 'smart-fill-cancel';
    cancel.innerText = '取消';
    panel.appendChild(title);
    panel.appendChild(confirm);
    panel.appendChild(cancel);
    overlay.appendChild(panel);
    const selections = new Array(matches.length).fill(true);
    matches.forEach((input, idx) => {
        const rect = input.getBoundingClientRect();
        const box = document.createElement('div');
        box.className = 'smart-fill-highlight selected';
        box.style.top = rect.top + 'px';
        box.style.left = rect.left + 'px';
        box.style.width = rect.width + 'px';
        box.style.height = rect.height + 'px';
        box.dataset.index = String(idx);
        const check = document.createElement('div');
        check.className = 'smart-fill-check';
        check.innerText = '✓';
        box.appendChild(check);
        overlay.appendChild(box);
    });
    function cleanup() {
        overlay.remove();
    }
    overlay.addEventListener('click', (e) => {
        const t = e.target;
        let box = null;
        if (t.classList && t.classList.contains('smart-fill-highlight')) {
            box = t;
        } else if (t.parentElement && t.parentElement.classList && t.parentElement.classList.contains('smart-fill-highlight')) {
            box = t.parentElement;
        }
        if (box) {
            const idx = parseInt(box.dataset.index, 10);
            selections[idx] = !selections[idx];
            if (selections[idx]) {
                box.classList.add('selected');
            } else {
                box.classList.remove('selected');
            }
        }
    });
    cancel.addEventListener('click', () => {
        cleanup();
    });
    confirm.addEventListener('click', () => {
        let count = 0;
        matches.forEach((input, idx) => {
            if (!selections[idx]) return;
            setNativeValue(input, textToFill);
            count++;
        });
        cleanup();
        showToast(`成功填充了 ${count} 个输入框！`);
    });
    document.body.appendChild(overlay);
}

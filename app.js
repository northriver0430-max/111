// Supabase配置 - 请填入你的Supabase项目信息
const SUPABASE_URL = ''; // https://maaidkcmvqogleajxfml.supabase.co
const SUPABASE_ANON_KEY = ''; // sb_publishable_DwDxtr9aWOlU0RK26DJifA_8a-MjTc3

// 从localStorage获取配置（如果用户通过其他方式设置了）
const supabaseUrl = localStorage.getItem('supabase_url') || SUPABASE_URL;
const supabaseKey = localStorage.getItem('supabase_key') || SUPABASE_ANON_KEY;

// 初始化Supabase客户端
let supabase = null;
if (supabaseUrl && supabaseKey && typeof window.supabase !== 'undefined') {
    supabase = window.supabase.createClient(supabaseUrl, supabaseKey);
} else if (!supabaseUrl || !supabaseKey) {
    console.warn('请配置Supabase URL和Key');
}

// 获取或生成用户ID
function getUserId() {
    let userId = localStorage.getItem('user_id');
    if (!userId) {
        userId = 'user_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        localStorage.setItem('user_id', userId);
    }
    return userId;
}

const userId = getUserId();

// 状态管理
const state = {
    currentConfig: null,
    conversations: [],
    isLoading: false
};

// DOM元素
const elements = {
    settingsBtn: document.getElementById('settings-btn'),
    configPanel: document.getElementById('config-panel'),
    closeConfig: document.getElementById('close-config'),
    saveConfig: document.getElementById('save-config'),
    apiUrl: document.getElementById('api-url'),
    apiKey: document.getElementById('api-key'),
    modelName: document.getElementById('model-name'),
    messageInput: document.getElementById('message-input'),
    generateBtn: document.getElementById('generate-btn'),
    screenText: document.getElementById('screen-text'),
    conversationList: document.getElementById('conversation-list')
};

// 初始化
async function init() {
    // 检查是否有保存的配置
    if (supabase) {
        await loadConfig();
    } else {
        // 如果没有Supabase配置，显示配置面板
        showConfigPanel();
        updateScreenText('请先配置Supabase');
    }
    
    // 加载对话历史
    await loadConversations();
    
    // 绑定事件
    bindEvents();
}

// 加载配置
async function loadConfig() {
    if (!supabase) return;
    
    try {
        const { data, error } = await supabase
            .from('api_configs')
            .select('*')
            .eq('user_id', userId)
            .single();
        
        if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
            console.error('加载配置失败:', error);
            return;
        }
        
        if (data) {
            state.currentConfig = data;
            // 配置已存在，隐藏配置面板
            hideConfigPanel();
            updateScreenText('READY');
        } else {
            // 配置不存在，显示配置面板
            showConfigPanel();
            updateScreenText('请配置API信息');
        }
    } catch (error) {
        console.error('加载配置时出错:', error);
        showConfigPanel();
    }
}

// 保存配置
async function saveConfig() {
    const apiUrl = elements.apiUrl.value.trim();
    const apiKey = elements.apiKey.value.trim();
    const modelName = elements.modelName.value.trim();
    
    if (!apiUrl || !apiKey || !modelName) {
        alert('请填写所有配置项');
        return;
    }
    
    if (!supabase) {
        alert('Supabase未配置，请先配置Supabase URL和Key');
        return;
    }
    
    try {
        // 检查是否已存在配置
        const { data: existing } = await supabase
            .from('api_configs')
            .select('id')
            .eq('user_id', userId)
            .single();
        
        const configData = {
            user_id: userId,
            api_url: apiUrl,
            api_key: apiKey,
            model_name: modelName
        };
        
        let error;
        if (existing) {
            // 更新现有配置
            const { error: updateError } = await supabase
                .from('api_configs')
                .update(configData)
                .eq('user_id', userId);
            error = updateError;
        } else {
            // 插入新配置
            const { error: insertError } = await supabase
                .from('api_configs')
                .insert([configData]);
            error = insertError;
        }
        
        if (error) {
            console.error('保存配置失败:', error);
            alert('保存配置失败: ' + error.message);
            return;
        }
        
        state.currentConfig = configData;
        hideConfigPanel();
        updateScreenText('READY');
        
        // 清空配置输入框
        elements.apiUrl.value = '';
        elements.apiKey.value = '';
        elements.modelName.value = '';
        
    } catch (error) {
        console.error('保存配置时出错:', error);
        alert('保存配置时出错: ' + error.message);
    }
}

// 调用API生成角色档案
async function generateProfile(message) {
    if (!state.currentConfig) {
        alert('请先配置API信息');
        showConfigPanel();
        return;
    }
    
    state.isLoading = true;
    updateScreenText('BREWING SOUL...');
    elements.generateBtn.disabled = true;
    elements.messageInput.disabled = true;
    
    try {
        const response = await fetch(state.currentConfig.api_url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${state.currentConfig.api_key}`
            },
            body: JSON.stringify({
                model: state.currentConfig.model_name,
                messages: [
                    {
                        role: 'system',
                        content: `你是一位资深的OC角色架构师。将用户的灵感碎片扩展为完整角色档案。

创作原则：
1. 拒绝平庸标签，要具体到行为场景
2. 每个优点背后有代价或创伤来源
3. 表层和深层要有戏剧性反差
4. 当前性格必须能从命运锚点回溯成因
5. 致命缺点是会在关键时刻毁掉一切的东西

严格返回JSON，无其他内容：
{
  "name": "姓名",
  "slogan": "一句话注解（15字内）",
  "surface": "表层特质",
  "depth": "深层反差",
  "flaw": "致命缺点（具体到行为场景）",
  "behavior": "标志性日常行为",
  "taboo": "绝对不做的事及触碰红线时的反应",
  "origin": "塑造Ta的关键过往事件",
  "color": "#HEX|一句话解释",
  "item": "关键道具及意义"
}`
                    },
                    {
                        role: 'user',
                        content: message
                    }
                ],
                temperature: 0.9,
                max_tokens: 1500
            })
        });
        
        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`API错误: ${response.status} ${errorText}`);
        }
        
        const data = await response.json();
        
        // 提取回复内容
        let responseText = '';
        if (data.choices && data.choices[0] && data.choices[0].message) {
            responseText = data.choices[0].message.content;
        } else {
            throw new Error('API返回格式不正确');
        }
        
        // 尝试解析JSON（可能包含markdown代码块）
        let jsonContent = responseText.trim();
        if (jsonContent.startsWith('```')) {
            jsonContent = jsonContent.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
        }
        
        const profileData = JSON.parse(jsonContent);
        
        // 保存对话到数据库
        await saveConversation(message, responseText);
        
        // 添加到对话列表
        addConversationToList(message, responseText);
        
        // 清空输入框
        elements.messageInput.value = '';
        updateScreenText('READY');
        
    } catch (error) {
        console.error('生成失败:', error);
        updateScreenText('ERROR: ' + error.message);
        setTimeout(() => {
            updateScreenText('READY');
        }, 2000);
    } finally {
        state.isLoading = false;
        elements.generateBtn.disabled = false;
        elements.messageInput.disabled = false;
        elements.messageInput.focus();
    }
}

// 保存对话到数据库
async function saveConversation(message, response) {
    if (!supabase) return;
    
    try {
        const { error } = await supabase
            .from('conversations')
            .insert([{
                user_id: userId,
                message: message,
                response: response
            }]);
        
        if (error) {
            console.error('保存对话失败:', error);
        }
    } catch (error) {
        console.error('保存对话时出错:', error);
    }
}

// 加载对话历史
async function loadConversations() {
    if (!supabase) return;
    
    try {
        const { data, error } = await supabase
            .from('conversations')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(20);
        
        if (error) {
            console.error('加载对话失败:', error);
            return;
        }
        
        state.conversations = data || [];
        
        // 渲染对话列表
        renderConversations();
    } catch (error) {
        console.error('加载对话时出错:', error);
    }
}

// 渲染对话列表
function renderConversations() {
    if (state.conversations.length === 0) {
        elements.conversationList.innerHTML = '<div class="empty-state">暂无对话记录</div>';
        return;
    }
    
    elements.conversationList.innerHTML = state.conversations
        .map(conv => {
            let responseText = conv.response;
            try {
                const parsed = JSON.parse(responseText);
                // 如果是JSON，格式化显示
                responseText = `姓名: ${parsed.name}\n${parsed.slogan ? `"${parsed.slogan}"\n\n` : ''}${parsed.surface ? `表层: ${parsed.surface}\n\n` : ''}${parsed.depth ? `反差: ${parsed.depth}\n\n` : ''}${parsed.flaw ? `致命缺点: ${parsed.flaw}\n\n` : ''}${parsed.behavior ? `行为模式: ${parsed.behavior}\n\n` : ''}${parsed.taboo ? `禁忌: ${parsed.taboo}\n\n` : ''}${parsed.origin ? `命运锚点: ${parsed.origin}\n\n` : ''}${parsed.color ? `代表色: ${parsed.color}\n\n` : ''}${parsed.item ? `关键道具: ${parsed.item}` : ''}`;
            } catch (e) {
                // 如果不是JSON，直接显示
            }
            
            return `
                <div class="conversation-item">
                    <div class="message-label">输入</div>
                    <div class="message-content">${escapeHtml(conv.message)}</div>
                    <div class="response-content">${escapeHtml(responseText)}</div>
                </div>
            `;
        })
        .join('');
}

// 添加对话到列表
function addConversationToList(message, response) {
    const conversation = {
        message: message,
        response: response,
        created_at: new Date().toISOString()
    };
    
    state.conversations.unshift(conversation);
    
    // 只保留最近20条
    if (state.conversations.length > 20) {
        state.conversations = state.conversations.slice(0, 20);
    }
    
    renderConversations();
    
    // 滚动到底部
    elements.conversationList.scrollTop = 0;
}

// 转义HTML
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// 更新屏幕文字
function updateScreenText(text) {
    elements.screenText.textContent = text;
}

// 显示配置面板
function showConfigPanel() {
    elements.configPanel.classList.remove('hidden');
}

// 隐藏配置面板
function hideConfigPanel() {
    elements.configPanel.classList.add('hidden');
}

// 绑定事件
function bindEvents() {
    // 设置按钮
    elements.settingsBtn.addEventListener('click', () => {
        showConfigPanel();
    });
    
    // 关闭配置面板
    elements.closeConfig.addEventListener('click', () => {
        hideConfigPanel();
    });
    
    // 点击背景关闭配置面板
    elements.configPanel.addEventListener('click', (e) => {
        if (e.target === elements.configPanel) {
            hideConfigPanel();
        }
    });
    
    // 保存配置
    elements.saveConfig.addEventListener('click', saveConfig);
    
    // 生成按钮
    elements.generateBtn.addEventListener('click', () => {
        const message = elements.messageInput.value.trim();
        if (!message) {
            elements.messageInput.classList.add('shake');
            setTimeout(() => {
                elements.messageInput.classList.remove('shake');
            }, 500);
            return;
        }
        generateProfile(message);
    });
    
    // 回车发送
    elements.messageInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            elements.generateBtn.click();
        }
    });
    
    // 配置面板输入框回车保存
    [elements.apiUrl, elements.apiKey, elements.modelName].forEach(input => {
        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                elements.saveConfig.click();
            }
        });
    });
}

// 页面加载完成后初始化
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}


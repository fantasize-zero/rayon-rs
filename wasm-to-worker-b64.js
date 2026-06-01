import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// 获取输出目录（命令行参数，默认为 'pkg'）
const outDir = process.argv[2] || 'pkg-parallel';
console.log(`Using output directory: ${outDir}`);

// 1. 从 Cargo.toml 读取包名
const cargoPath = path.join(__dirname, 'Cargo.toml');
if (!fs.existsSync(cargoPath)) {
    console.error('Error: Cargo.toml not found in current directory.');
    process.exit(1);
}
const cargoContent = fs.readFileSync(cargoPath, 'utf8');
const nameMatch = cargoContent.match(/^name\s*=\s*"([^"]+)"/m);
if (!nameMatch) {
    console.error('Error: Could not find package name in Cargo.toml');
    process.exit(1);
}
const packageName = nameMatch[1];
console.log(`Package name from Cargo.toml: ${packageName}`);

// 2. 生成文件基础名（将连字符替换为下划线）
const baseName = packageName.replace(/-/g, '_');
console.log(`Base name for files: ${baseName}`);

const wasmPath = path.join(__dirname, outDir, `${baseName}_bg.wasm`);
const jsPath = path.join(__dirname, outDir, `${baseName}.js`);
const backupPath = jsPath + '.bak';

// 检查文件是否存在
if (!fs.existsSync(wasmPath)) {
    console.error(`Error: Wasm file not found at ${wasmPath}`);
    process.exit(1);
}
if (!fs.existsSync(jsPath)) {
    console.error(`Error: JS file not found at ${jsPath}`);
    process.exit(1);
}

// 3. 读取 Wasm 并转为 Base64
console.log('Reading Wasm file...');
const wasmBuffer = fs.readFileSync(wasmPath);
const base64 = wasmBuffer.toString('base64');
console.log(`Base64 length: ${base64.length}`);

// 4. 读取原 JS 文件
let jsCode = fs.readFileSync(jsPath, 'utf8');

// 5. 备份
fs.writeFileSync(backupPath, jsCode, 'utf8');
console.log(`Backup created: ${backupPath}`);

// 6. 在文件开头插入 Base64 常量（放在第一个 import 之后）
const importRegex = /^import\s+.*?;\n/m;
const match = jsCode.match(importRegex);
if (match) {
    const importEndIndex = match.index + match[0].length;
    jsCode = jsCode.slice(0, importEndIndex) + `\nconst b64 = "${base64}";\n` + jsCode.slice(importEndIndex);
    console.log('Inserted b64 constant after import.');
} else {
    jsCode = `const b64 = "${base64}";\n` + jsCode;
    console.warn('No import statement found, inserted at top.');
}

// 辅助函数：删除指定函数（基于大括号匹配）
function removeFunction(code, funcName, isAsync = false) {
    const asyncPrefix = isAsync ? 'async\\s+' : '';
    const regexStr = `${asyncPrefix}function\\s+${funcName}\\s*\\([^)]*\\)\\s*\\{`;
    const startRegex = new RegExp(regexStr);
    const startMatch = code.match(startRegex);
    if (!startMatch) {
        console.warn(`Function ${funcName} not found.`);
        return code;
    }
    const startIndex = startMatch.index;
    const bodyStart = code.indexOf('{', startIndex);
    if (bodyStart === -1) {
        console.warn(`Could not find body start for ${funcName}`);
        return code;
    }
    let braceCount = 1;
    let pos = bodyStart + 1;
    while (pos < code.length && braceCount > 0) {
        if (code[pos] === '{') braceCount++;
        else if (code[pos] === '}') braceCount--;
        pos++;
    }
    const endIndex = pos;
    console.log(`Removed function ${funcName} (${startIndex}-${endIndex})`);
    return code.slice(0, startIndex) + code.slice(endIndex);
}

// 7. 删除原有的 initSync 和 __wbg_init
jsCode = removeFunction(jsCode, 'initSync', false);
jsCode = removeFunction(jsCode, '__wbg_init', true);

// 8. 新函数定义（基于 Base64）
const newFunctions = `
let cachedCompiledModule = null;

// ----- 新 initSync 函数 (base64 内嵌 + 缓存，优先使用传入模块) -----
function initSync(module, memory) {
    if (wasm !== undefined) return wasm;

    let thread_stack_size;
    // 兼容旧式参数传递：如果第一个参数是对象，从中提取 memory 和 thread_stack_size
    if (typeof module !== 'undefined') {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({ module, memory, thread_stack_size } = module);
        } else {
            console.warn('using deprecated parameters for \`initSync()\`; pass a single object instead');
        }
    }

    const imports = __wbg_get_imports(memory);

    // 决定使用哪个模块
    let moduleToUse;
    if (module instanceof WebAssembly.Module) {
        // 优先使用传入的模块（例如从 Worker 主线程接收的）
        moduleToUse = module;
    } else {
        // 否则使用缓存的或从 Base64 编译
        if (!cachedCompiledModule) {
            const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
            cachedCompiledModule = new WebAssembly.Module(bytes);
        }
        moduleToUse = cachedCompiledModule;
    }

    const instance = new WebAssembly.Instance(moduleToUse, imports);
    return __wbg_finalize_init(instance, moduleToUse, thread_stack_size);
}

// ----- 新 __wbg_init 函数 (base64 内嵌 + 缓存，优先使用传入模块) -----
async function __wbg_init(module_or_path, memory) {
    if (wasm !== undefined) return wasm;

    let thread_stack_size;
    if (typeof module_or_path !== 'undefined') {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            // 传入的是配置对象
            ({ module_or_path, memory, thread_stack_size } = module_or_path);
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead');
        }
    }

    const imports = __wbg_get_imports(memory);

    // 决定使用哪个模块
    let moduleToUse;
    if (module_or_path instanceof WebAssembly.Module) {
        // 优先使用传入的模块
        moduleToUse = module_or_path;
    } else {
        // 否则使用缓存的或从 Base64 编译
        if (!cachedCompiledModule) {
            const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
            cachedCompiledModule = new WebAssembly.Module(bytes);
        }
        moduleToUse = cachedCompiledModule;
    }

    const instance = await WebAssembly.instantiate(moduleToUse, imports);
    return __wbg_finalize_init(instance, moduleToUse, thread_stack_size);
}
`;

// 9. 在文件末尾的 export 语句之前插入新函数
const exportIndex = jsCode.lastIndexOf('export {');
if (exportIndex !== -1) {
    jsCode = jsCode.slice(0, exportIndex) + newFunctions + '\n' + jsCode.slice(exportIndex);
    console.log('Inserted new functions before export statements.');
} else {
    jsCode += newFunctions;
    console.log('Inserted new functions at end of file.');
}

// 10. 写回文件
fs.writeFileSync(jsPath, jsCode, 'utf8');
console.log('Modified file saved successfully. Original backed up as .bak');
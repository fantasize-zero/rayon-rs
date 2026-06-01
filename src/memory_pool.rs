use wasm_bindgen::prelude::*;
use rayon::prelude::*;
use std::sync::Mutex;

// 线程局部内存池
thread_local! {
    static MEMORY_POOL: Mutex<Vec<Vec<u8>>> = Mutex::new(Vec::new());
}

#[wasm_bindgen]
pub struct MemoryPool;

#[wasm_bindgen]
impl MemoryPool {
    pub fn allocate_with_pool(size: usize) -> Vec<u8> {
        MEMORY_POOL.with(|pool| {
            let mut pool = pool.lock().unwrap();
            if let Some(mut vec) = pool.pop() {
                vec.resize(size, 0);
                vec
            } else {
                vec![0; size]
            }
        })
    }

    pub fn release_to_pool(mut data: Vec<u8>) {
        data.clear();
        MEMORY_POOL.with(|pool| {
            let mut pool = pool.lock().unwrap();
            pool.push(data);
        });
    }
}
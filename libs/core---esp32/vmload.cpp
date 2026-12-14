#include "pxt.h"
#include "esp_idf_version.h"
#if ESP_IDF_VERSION >= ESP_IDF_VERSION_VAL(5, 0, 0)
#include "esp_mmu_map.h"
extern "C" char _rodata_reserved_end;
#endif

namespace pxt {

VMImage *vmImg;
TaskHandle_t userCodeTask;

#if ESP_IDF_VERSION >= ESP_IDF_VERSION_VAL(5, 0, 0)
static void reserveExtraDromMmuPages() {
    const uintptr_t pageSize = CONFIG_MMU_PAGE_SIZE;
    uintptr_t reservedEnd = ((uintptr_t)&_rodata_reserved_end + pageSize - 1) & ~(pageSize - 1);

    int reservedPages = 0;
    for (uintptr_t page = reservedEnd;; page += pageSize) {
        esp_paddr_t paddr = 0;
        mmu_target_t target = MMU_TARGET_FLASH0;
        if (esp_mmu_vaddr_to_paddr((void *)page, &paddr, &target) != ESP_OK) {
            break;
        }
        void *mapped = NULL;
        esp_err_t err = esp_mmu_map(
            paddr,
            pageSize,
            target,
            (mmu_mem_caps_t)(MMU_MEM_CAP_READ | MMU_MEM_CAP_8BIT | MMU_MEM_CAP_32BIT),
            ESP_MMU_MMAP_FLAG_PADDR_SHARED,
            &mapped);
        if (err != ESP_OK || mapped != (void *)page) {
            dmesg("vm: failed to reserve MMU page %p (err=%d, mapped=%p)", (void *)page, (int)err, mapped);
            break;
        }
        reservedPages++;
    }
    if (reservedPages > 0) {
        dmesg("vm: reserved %d extra DROM MMU page(s) from %p", reservedPages, (void *)reservedEnd);
    }
}
#endif

static void vmStartCore(uint8_t *data, unsigned len) {
    unloadVMImage(vmImg);
    vmImg = NULL;

    userCodeTask = xTaskGetCurrentTaskHandle();

    gcPreStartup();

    auto img = loadVMImage(data, len);
    if (img->errorCode) {
        dmesg("validation error %d at 0x%x", img->errorCode, img->errorOffset);
        return;
    } else {
        dmesg("Validation OK");
    }
    vmImg = img;

    gcStartup();

    globals = (TValue *)app_alloc(sizeof(TValue) * getNumGlobals());
    memset(globals, 0, sizeof(TValue) * getNumGlobals());

    initRuntime();
}

void vmStart() {
#if ESP_IDF_VERSION >= ESP_IDF_VERSION_VAL(5, 0, 0)
    reserveExtraDromMmuPages();
#endif
    memInfo();
    install_gpio0_handler();

    auto sect = (VMImageSection *)PXT_EXPORTData[5];
    auto hd = (VMImageHeader *)sect->data;
    if (sect->type != SectionType::InfoHeader || hd->magic0 != VM_MAGIC0 || hd->imageSize < 256) {
        dmesg("invalid image at %p", sect);
        return;
    }

    vmStartCore((uint8_t *)sect, hd->imageSize);
}

//% expose
void updateScreen(Image_ img) {
    // dummy
}

} // namespace pxt
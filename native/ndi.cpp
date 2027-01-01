#include "frames.h"
#include <Processing.NDI.Lib.h>
#include <thread>
#include <chrono>

int run(std::string mode){
    if(mode=="send"){
        NDIlib_send_create_t config("VJ System",nullptr,false,false);
        auto sender=NDIlib_send_create(&config);
        if(!sender)return 2;
        NDIlib_video_frame_v2_t frame(1920,1080,NDIlib_FourCC_type_RGBA,30,1);
        frame.line_stride_in_bytes=1920*4;
        int result=output([&](unsigned char* pixels){
            frame.p_data=pixels;
            NDIlib_send_send_video_v2(sender,&frame);
            return true;
        });
        NDIlib_send_destroy(sender);
        return result;
    }
    const auto name=mode=="list"?std::string():sourceName();
    auto finder=NDIlib_find_create_v2();
    if(!finder)return 3;
    std::this_thread::sleep_for(std::chrono::milliseconds(1600));
    uint32_t count=0;
    const auto sources=NDIlib_find_get_current_sources(finder,&count);
    NDIlib_recv_instance_t receiver=nullptr;
    for(uint32_t i=0;i<count;++i){
        if(mode=="list")puts(sources[i].p_ndi_name);
        else if(name==sources[i].p_ndi_name){
            NDIlib_recv_create_v3_t config(sources[i],NDIlib_recv_color_format_RGBX_RGBA,NDIlib_recv_bandwidth_highest,false);
            receiver=NDIlib_recv_create_v3(&config);
            break;
        }
    }
    NDIlib_find_destroy(finder);
    if(mode=="list")return 0;
    if(!receiver)return 4;
    int empty=0;
    while(getchar()!=EOF){
        NDIlib_video_frame_v2_t frame;
        auto type=NDIlib_recv_capture_v2(receiver,&frame,nullptr,nullptr,200);
        if(type==NDIlib_frame_type_error)break;
        if(type!=NDIlib_frame_type_video){
            if(++empty>20||!respond())break;
            continue;
        }
        empty=0;
        bool ok=validSize(frame.xres,frame.yres)&&frame.p_data&&frame.line_stride_in_bytes>=4*frame.xres;
        if(ok&&frame.FourCC==NDIlib_FourCC_type_RGBX){
            for(int y=0;y<frame.yres;++y)
                for(int x=0;x<frame.xres;++x)frame.p_data[y*frame.line_stride_in_bytes+4*x+3]=255;
        }else if(frame.FourCC!=NDIlib_FourCC_type_RGBA)ok=false;
        if(ok)ok=respond(frame.p_data,frame.xres,frame.yres,frame.line_stride_in_bytes);
        NDIlib_recv_free_video_v2(receiver,&frame);
        if(!ok)break;
    }
    NDIlib_recv_destroy(receiver);
    return 0;
}

int main(int argc,char** argv){
    binaryPipes();
    if(!NDIlib_initialize())return 1;
    int result=run(argc>1?argv[1]:"send");
    NDIlib_destroy();
    return result;
}

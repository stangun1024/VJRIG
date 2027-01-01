#include "frames.h"
#include <SpoutDX.h>

int main(int argc,char** argv){
    binaryPipes();
    spoutDX sender;
    sender.DisableSpoutLog();
    if(!sender.OpenDirectX11()) return 1;
    if(argc>1 && std::string(argv[1])=="list"){
        for(auto& name:sender.GetSenderList()) puts(name.c_str());
        return 0;
    }
    if(argc>1 && std::string(argv[1])=="receive"){
        const auto name=sourceName();
        if(name.empty())return 2;
        sender.SetReceiverName(name.c_str());
        std::vector<unsigned char> pixels;
        while(getchar()!=EOF){
            unsigned w=0,h=0;
            HANDLE handle=nullptr;
            DWORD format=0;
            if(!sender.GetSenderInfo(name.c_str(),w,h,handle,format)||!validSize(w,h))return 3;
            pixels.resize(size_t(w)*h*4);
            if(!sender.ReceiveImage(pixels.data(),w,h))return 4;
            if(sender.IsUpdated()||!sender.IsFrameNew()){
                if(!respond())break;
                continue;
            }
            if(!respond(pixels.data(),w,h,w*4))break;
        }
        sender.ReleaseReceiver();
        return 0;
    }
    sender.SetSenderName("VJ System");
    sender.SetSenderFormat(DXGI_FORMAT_R8G8B8A8_UNORM);
    int result=output([&](unsigned char* pixels){return sender.SendImage(pixels,1920,1080);});
    sender.ReleaseSender();
    return result;
}

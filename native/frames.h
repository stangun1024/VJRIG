#pragma once
#include <cstdio>
#include <fcntl.h>
#include <io.h>
#include <vector>
#include <string>
#include <cstdint>

inline void binaryPipes(){
    _setmode(_fileno(stdin), _O_BINARY);
    _setmode(_fileno(stdout), _O_BINARY);
    setvbuf(stdout, nullptr, _IOFBF, 65536);
}
inline bool respond(const unsigned char* data=nullptr, unsigned width=0, unsigned height=0, int stride=0){
    uint32_t header[]={width,height};
    if(fwrite(header,sizeof(header),1,stdout)!=1) return false;
    for(unsigned i=0;i<height;++i){
        if(fwrite(data,4,width,stdout)!=width) return false;
        data+=stride;
    }
    return fflush(stdout)==0;
}
inline bool validSize(unsigned width,unsigned height){
    return width && height && width<=4096 && height<=4096 && width*height<=4096*2160;
}
inline std::string sourceName(){
    char name[1025]={};
    if(!fgets(name,sizeof(name),stdin))return {};
    return std::string(name).substr(0,std::string(name).find('\n'));
}
template<typename Send> int output(Send send){
    std::vector<unsigned char> pixels(1920*1080*4);
    while(fread(pixels.data(),1,pixels.size(),stdin)==pixels.size()){
        if(!send(pixels.data())) return 2;
        if(putchar(1)==EOF || fflush(stdout)!=0) break;
    }
    return 0;
}

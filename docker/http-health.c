#include <sys/socket.h>
#include <sys/time.h>
#include <arpa/inet.h>
#include <unistd.h>
#include <string.h>

int main(void) {
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) return 1;
    struct timeval timeout = {2, 0};
    setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &timeout, sizeof(timeout));
    setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &timeout, sizeof(timeout));
    struct sockaddr_in address = {.sin_family=AF_INET,.sin_port=htons(8080)};
    inet_pton(AF_INET, "127.0.0.1", &address.sin_addr);
    if (connect(fd, (struct sockaddr *)&address, sizeof(address)) < 0) { close(fd); return 1; }
    const char *request = "GET /health HTTP/1.0\r\nHost: localhost\r\n\r\n";
    if (send(fd, request, strlen(request), 0) != (ssize_t)strlen(request)) { close(fd); return 1; }
    char response[32] = {0};
    int read_bytes = 0;
    while (read_bytes < 12) {
        ssize_t count = recv(fd, response + read_bytes, sizeof(response)-1-read_bytes, 0);
        if (count <= 0) { close(fd); return 1; }
        read_bytes += count;
    }
    close(fd);
    return strncmp(response, "HTTP/1.", 7) == 0 && strncmp(response+8, " 200", 4) == 0 ? 0 : 1;
}

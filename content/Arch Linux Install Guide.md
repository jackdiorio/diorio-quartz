
This is a general and personal guide to installing Arch Linux and using `iwd` with `systemd-networkd` for the wifi setup.

There are many different ways to install Arch Linux on your machine, for the best results or any questions, please consult the wiki: https://wiki.archlinux.org/title/installation_guide

1. Boot to live environment

2. Verify boot mode: <br>
    `#> ls /sys/firmware/efi/efivars` 
    
    You should see the listed contents of the directory

To setup a wireless network connection via `iwd`:

3. Launch the wifi prompt:

    `#> iwctl`
 
4. Find your device:

    `#> device list`

5. Look for networks

    `#> station [device name] scan`
    
    `#> station [device name] get-networks`

6. Connect:

    `#> station [device name] connect [SSID]`

	If a config file is required for connection due to security, create `/var/lib/iwd/ssid-name.auth-method`

	Example config (802.1X PEAP): `/var/lib/iwd/[ssid].8021x`
	 
	```
	 [Security]
	 EAP-Method=PEAP
	 EAP-Identity=anonymous
	 EAP-PEAP-Phase2-Method=MSCHAPV2
	 EAP-PEAP-Phase2-Identity=(username)
	 EAP-PEAP-Phase2-Password=(password)

	 [Settings]
	 AutoConnect=true
	```

	 Change the file to protect your info:
	 
	`#> chmod 600 /var/lib/iwd/[ssid].8021x`


2. Exit iwctl and verify connection:

    `#> ping archlinux.org`

3. Sync time and date:

    `#> timedatectl set-ntp true`
    
    `#> timedatectl status`

4. Set up disk partitions:

   ` #> cfdisk`

    If your machine boots from multiple drives, access another drive with:
    `#> cfdisk dev/nvme0n1`

    Allocate two paritions, the root partition and a swap partition
    The swap partition should be at least 2-4GB and up to your amount of installed RAM

    Ensure after allocating both spaces that you set the type of the swap partition to 'Linux swap'

    Write changes and exit `cfdisk`, make sure to note the name of each partition

5. Format the root partition:

    `#> mkfs.ext4 /dev/[root partition]`

6. Format the swap partition:

	` #> mkswap /dev/[swap partition]`
	
     Enable swap:
     
    ` #> swapon /dev/[swap partition]`

7. Mount the root directory:

    ` #> mount /dev/[root partition] /mnt`

8. Make a directory for the EFI partition:

     `#> mkdir /mnt/efi`

9. Mount EFI partition on EFI mount point:

    `#> mount /dev/[EFI partition] /mnt/efi`

10. Install base system and firmware:

    ` #> pacstrap /mnt base linux linux-firmware`

11. Generate fstab file:

    ` #> genfstab -U /mnt >> /mnt/etc/fstab`

12. Change root into new system:

    ` #> arch-chroot /mnt`

13. Set the time-zone:

    ` #> ln -sf /usr/share/zoneinfo/[region]/[city] /etc/localtime`

14. Sync the hardware clock:

    ` #> hwclock --systohc`

15. Edit /etc/locale.gen using your preffered editor and uncomment your locale, i.e:

    `en_US.UTF-8 UTF-8`, for US English

16. Generate un-commented locales:

    ` #> locale-gen`

17. Create a new locale config and enter your locale, i.e:

    `` #> echo 'LANG=en_US.UTF-8' >/etc/locale.conf``, for US English

18. Set hostname (e.g. arch):

    ` #> echo arch >/etc/hostname`

19. Setup your Internet Connection

	 Below are the steps for using `iwd` and `systemd-networkd` to connect to the internet, if you prefer another method of connection, please either consult the official wiki or another guide

	 Start / enable `iwd`:
	
	  `#> systemctl enable iwd && systemctl start iwd`

	 Create the file `/etc/iwd/main.conf` with the following:
	```
	[General]
	use_default_interface=true
	```
	
	List all network interfaces:
	
	`#> ip link`
	
	Note the name of the active wifi / ethernet interface you intend to use

	 Create a file `/etc/systemd/network/wifi.network` with the following:
 
	```
	[Match]
	Name=[interface name or * for every interface]

	[Network]
	DHCP=yes
	IPv6PrivacyExtensions=true
	```
  

	Start / enable `systemd-networkd`:

	  `#> systemctl enable systemd-networkd.service && systemctl start systemd-networkd.service`

	 Start / enable `systemd-resolved` for name resolution:
	
	  `#> systemctl enable systemd-resolved.service && systemctl start systemd-resolved.service`

	 Recreate any network config files in `/var/lib/iwd/ssid-name.auth-method` (See 6.e)

	 Launch `iwd` controller:
	 
	  `#> iwctl`
	  
	  Use commands from above to connect to the internet (See 3-7)
	  

20. Install GRUB:

    `` #> pacman -S grub`

	Note: For dual-booted systems, also install:
	
	`#> pacman -S efibootmgr os-prober`

	`#> grub-install --target=x86_64-efi --efi-directory=/efi --bootloader-id=GRUB`

21. Install grub config:

     `#> grub-mkconfig -o /boot/grub/grub.cfg`

 Note: If dual booting, make sure `GRUB_DISABLE_OS_PROBER=false` in `/etc/default/grub`, and repeat the step above if necessary until every present operating system is listed from the output of the command above.

22. Set password for root:
    `` #> passwd

23. Reboot:
     `#> exit
     `#> umount -R /mnt
     `#> reboot


 Note: Make sure you boot from the partition with the linux filesystem (if dual-booting)
 
```
                                   .''.       
       .''.      .        *''*    :_\/_:     . 
      :_\/_:   _\(/_  .:.*_\/_*   : /\ :  .'.:.'.
  .''.: /\ :   ./)\   ':'* /\ * :  '..'.  -=:o:=-
 :_\/_:'.:::.    ' *''*    * '.\'/.' _\(/_'.':'.'
 : /\ : :::::     *_\/_*     -= o =-  /)\    '  *
  '..'  ':::'     * /\ *     .'/.\'.   '
      *            *..*         :
        *
        *
```

**CONGRATULATIONS!**
You are now a proud linux user.

### Post Installation

 These are general reccomendations for setting up a linux machine, for more options
 please consult the arch wiki: https://wiki.archlinux.org/title/General_recommendations

 Install sudo and zsh:
  `#> pacman -S sudo zsh

 Add a user (e.g. john):
  `#> useradd -m -g users -s /usr/bin/zsh john

 Set user password:
  `#> passwd john

 Edit `/etc/sudoers` using `vi`:
  `#> EDITOR=vi visudo`, note that you must use `vi` to edit the file

  Add user permissions, i.e:
  `john ALL=(ALL) ALL


### Recovery

 In the case of an unaccesible installation:
  1. Boot from iso (may have to launch grub from EFI menu)
  2. `mount /dev/(filesystem partition) /mnt`
  3. `pacman --sysroot=/mnt -Syu`

 If clock goes out of sync and resync not working, use live environment
